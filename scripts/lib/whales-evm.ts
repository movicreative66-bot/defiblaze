/**
 * Whale tracker for EVM chains (Ethereum, BNB Chain). Each run reads the blocks since the last run and keeps every
 * transfer of the tracked assets worth at least MIN_MOVE_USD, labels both ends with the exchanges' own wallet lists,
 * classifies the move and values the wallets involved. Chain settings live in scripts/fetch-whales-<chain>.ts.
 *
 *  - ERC-20 transfers: `eth_getLogs` (Transfer event) on PublicNode (free). Ranges that return too many results
 *    are split in two; "pruned history" answers (a node without that range) are retried. Optionally Alchemy
 *    `alchemy_getAssetTransfers` by contract as a fallback (Ethereum only: on BNB Chain it would cost too much).
 *  - Native coin: Alchemy `alchemy_getAssetTransfers` (category external), or full blocks on PublicNode
 *    (scripts/lib/evm-block-scan.ts) for BNB Chain, when enabled for the chain.
 *  - Prices: CoinMarketCap quotes/latest, one call for every asset (1 credit).
 *  - Wallet value: native balance + balanceOf of each tracked token, on PublicNode.
 *
 * A run that fails writes nothing but the error in <chain>_state.json, so the next run reads the same blocks again.
 * Sources and costs: docs/DATA_SOURCES.md ("Seguimiento de ballenas").
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { loadEnv, optionalEnv } from "./env";
import { fetchJson } from "./http";
import { readData, writeData } from "./io";
import { scanNativeBlocks } from "./evm-block-scan";
import { evmRpc, mapLimit, type EvmRpc } from "./evm-rpc";
import {
  ExchangeWalletsSchema,
  MIN_MOVE_USD,
  MOVES_KEEP_DAYS,
  MovesSchema,
  WALLETS_KEEP_DAYS,
  WalletsSchema,
  WhaleStateSchema,
  ZERO_ADDRESS,
  classifyMove,
  isWhaleMove,
  tierOf,
  type Move,
  type Wallet,
  type WhaleState,
} from "../../src/lib/whales";

export const DIR = "whales";
/** Exchange addresses too many for the repository (customer deposit lists), kept in the robot's cache. */
export const DEPOSITS_CACHE_DIR = path.join(process.cwd(), ".cache", "whales");

export interface EvmToken {
  asset: string;
  address: string;
  decimals: number;
  cmcId: number;
}

export interface EvmWhaleConfig {
  chain: "eth" | "bsc" | "hype";
  alchemyHost: string;
  publicNodeUrl: string;
  /**
   * Native coin: read with Alchemy's transfer index ("alchemy", paid in compute units) or from full blocks on
   * PublicNode ("blocks", free; its own cursor and a time limit per run).
   */
  native: { asset: string; cmcId: number; enabled: boolean; source?: "alchemy" | "blocks"; scan?: { batch: number; parallel: number; minutes: number; pauseMs?: number } };
  tokens: readonly EvmToken[];
  /** Blocks per run when catching up, blocks read by the first run, blocks left out at the tip. */
  maxBlocks: number;
  firstBlocks: number;
  confirmations: number;
  /** Starting block range of each eth_getLogs request (split when the node says it is too much). */
  logChunk: number;
  /** Use Alchemy's transfers when PublicNode fails for a token (paid in compute units). */
  alchemyTokenFallback: boolean;
}

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
/** A wallet is valued again only if its last valuation is older than this. */
const REVALUE_MS = 6 * 3600_000;
const MAX_MOVES = 6_000;
/** Native block scans that fail this many runs in a row are paused (see the robot's failure report). */
const NATIVE_MAX_FAILURES = 6;

const hex = (n: number) => `0x${n.toString(16)}`;
const units = (raw: bigint, decimals: number) => Number(raw) / 10 ** decimals;
const addr = (topic: string) => `0x${topic.slice(-40)}`.toLowerCase();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Log {
  transactionHash: string;
  logIndex: string;
  blockNumber: string;
  topics: string[];
  data: string;
}

interface RawMove {
  id: string;
  block: number;
  time: string | null;
  tx: string;
  asset: string;
  amount: number;
  usd: number;
  from: string;
  to: string;
}

export async function prices(apiKey: string, ids: number[]): Promise<Map<number, number>> {
  const res = await fetchJson(
    `https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest?id=${ids.join(",")}`,
    z.object({ data: z.array(z.object({ id: z.number(), quote: z.array(z.object({ symbol: z.string(), price: z.number() })) })) }),
    { label: "CoinMarketCap quotes/latest", headers: { "X-CMC_PRO_API_KEY": apiKey, Accept: "application/json" }, retries: 2 },
  );
  const out = new Map<number, number>();
  for (const c of res.data) {
    const usd = c.quote.find((q) => q.symbol === "USD")?.price;
    if (usd && usd > 0) out.set(c.id, usd);
  }
  for (const id of ids) if (!out.has(id)) throw new Error(`CoinMarketCap: no USD price for id ${id}`);
  return out;
}

/** Transfer logs of one token, splitting ranges the node refuses as too large and retrying pruned answers. */
async function tokenLogs(pn: EvmRpc, token: string, from: number, to: number): Promise<Log[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await pn.call<Log[]>("eth_getLogs", [{ fromBlock: hex(from), toBlock: hex(to), address: token, topics: [TRANSFER_TOPIC] }]);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (/exceeds max results|too many results|response size|limit exceeded/i.test(m) && to > from) {
        const mid = Math.floor((from + to) / 2);
        return [...(await tokenLogs(pn, token, from, mid)), ...(await tokenLogs(pn, token, mid + 1, to))];
      }
      if (/pruned/i.test(m) && attempt < 8) {
        await sleep(1_500);
        continue;
      }
      throw e;
    }
  }
}

/** Fallback for one token and block range: Alchemy's transfers, reshaped as Transfer logs. */
async function alchemyTokenLogs(alchemy: EvmRpc, contract: string, a: number, b: number): Promise<Log[]> {
  const out: Log[] = [];
  let pageKey: string | undefined;
  do {
    const r = await alchemy.call<{ transfers: { uniqueId: string; hash: string; blockNum: string; from: string; to: string | null; rawContract: { value: string | null } }[]; pageKey?: string }>(
      "alchemy_getAssetTransfers",
      [{ fromBlock: hex(a), toBlock: hex(b), category: ["erc20"], contractAddresses: [contract], excludeZeroValue: true, ...(pageKey ? { pageKey } : {}) }],
    );
    for (const x of r.transfers) {
      if (!x.to || !x.rawContract.value) continue;
      out.push({
        transactionHash: x.hash,
        logIndex: hex(Number(x.uniqueId.split(":log:")[1] ?? "0")),
        blockNumber: x.blockNum,
        topics: [TRANSFER_TOPIC, `0x${x.from.slice(2).padStart(64, "0")}`, `0x${x.to.slice(2).padStart(64, "0")}`],
        data: `0x${BigInt(x.rawContract.value).toString(16).padStart(64, "0")}`,
      });
    }
    pageKey = r.pageKey;
  } while (pageKey);
  return out;
}

/** Native balance and balanceOf of every tracked token (amounts above zero), on PublicNode. */
export async function evmBalances(pn: EvmRpc, cfg: EvmWhaleConfig, address: string): Promise<{ asset: string; amount: number }[]> {
  const out = [{ asset: cfg.native.asset, amount: units(BigInt(await pn.call<string>("eth_getBalance", [address, "latest"])), 18) }];
  for (const t of cfg.tokens) {
    const r = await pn.call<string>("eth_call", [{ to: t.address, data: `0x70a08231${address.slice(2).padStart(64, "0")}` }, "latest"]);
    const amount = units(BigInt(r === "0x" ? 0 : r), t.decimals);
    if (amount > 0) out.push({ asset: t.asset, amount });
  }
  return out;
}

/** Exchange wallets of a chain: the published hot/cold and reserve lists plus the cached deposit lists. */
export function loadExchangeLabels(chain: string): Map<string, string> {
  const labels = new Map<string, string>();
  for (const w of readData(DIR, "exchange_wallets.json", ExchangeWalletsSchema) ?? []) if (w.chain === chain) labels.set(w.address, w.exchange);
  const file = path.join(DEPOSITS_CACHE_DIR, `deposits_${chain}.txt`);
  if (existsSync(file)) {
    // First line: "# <exchange> <snapshot id>"; then one address per line.
    const [head, ...lines] = readFileSync(file, "utf8").split("\n");
    const exchange = head.replace(/^#\s*/, "").split(" ")[0];
    for (const l of lines) if (l) labels.set(l.trim(), exchange);
  }
  return labels;
}

export async function runEvmWhales(cfg: EvmWhaleConfig): Promise<void> {
  loadEnv();
  const alchemyKey = optionalEnv("ALCHEMY_API_KEY");
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY is not set");
  if (!cmcKey) throw new Error("CMC_API_KEY is not set");
  const { chain } = cfg;
  const alchemy = evmRpc("Alchemy", `https://${cfg.alchemyHost}/v2/${alchemyKey}`, { metered: true });
  const pn = evmRpc("PublicNode", cfg.publicNodeUrl, { timeoutMs: 120_000 });

  const state: WhaleState = readData(DIR, `${chain}_state.json`, WhaleStateSchema) ?? { chain, lastBlock: null, updatedAt: null, lastRun: null, errors: [] };
  const now = new Date();
  // A failed run must not move the native cursor past moves it did not save.
  const nativeBlockBefore = state.nativeBlock;
  try {
    const price = await prices(cmcKey, [...new Set([cfg.native.cmcId, ...cfg.tokens.map((t) => t.cmcId)])]);
    const nativePrice = price.get(cfg.native.cmcId)!;
    const latest = parseInt(await pn.call<string>("eth_blockNumber", []).catch(() => alchemy.call<string>("eth_blockNumber", [])), 16);
    const tip = latest - cfg.confirmations;
    const from = state.lastBlock === null ? tip - cfg.firstBlocks + 1 : state.lastBlock + 1;
    const to = Math.min(tip, from + cfg.maxBlocks - 1);
    if (to < from) {
      console.log("No new blocks");
      return;
    }
    console.log(`${chain}: blocks ${from}–${to} (${to - from + 1})`);

    // ---------------------------------------------------------------- transfers
    const raw: RawMove[] = [];
    let transfersRead = 0;
    for (const t of cfg.tokens) {
      const usdPrice = price.get(t.cmcId)!;
      for (let a = from; a <= to; a += cfg.logChunk) {
        const b = Math.min(to, a + cfg.logChunk - 1);
        let logs: Log[];
        try {
          logs = await tokenLogs(pn, t.address, a, b);
        } catch (e) {
          if (!cfg.alchemyTokenFallback) throw e;
          console.warn(`PublicNode getLogs ${t.asset} ${a}–${b} failed (${e instanceof Error ? e.message : e}); using Alchemy`);
          logs = await alchemyTokenLogs(alchemy, t.address, a, b);
        }
        transfersRead += logs.length;
        for (const l of logs) {
          if (l.topics.length < 3 || l.data.length < 66) continue;
          const amount = units(BigInt(l.data.slice(0, 66)), t.decimals);
          const usd = amount * usdPrice;
          if (usd < MIN_MOVE_USD) continue;
          raw.push({
            id: `${l.transactionHash}:${parseInt(l.logIndex, 16)}`,
            block: parseInt(l.blockNumber, 16),
            time: null,
            tx: l.transactionHash,
            asset: t.asset,
            amount,
            usd,
            from: addr(l.topics[1]),
            to: addr(l.topics[2]),
          });
        }
      }
    }
    let nativeNote = "";
    if (cfg.native.enabled && cfg.native.source === "blocks") {
      // Native coin from full blocks on PublicNode, with its own cursor; a failure here never stops the run.
      const failures = state.nativeFailures ?? 0;
      if (failures >= NATIVE_MAX_FAILURES) {
        nativeNote = ` Native ${cfg.native.asset} paused after ${failures} failed runs.`;
      } else {
        let nFrom = (state.nativeBlock ?? from - 1) + 1;
        if (to - nFrom + 1 > cfg.maxBlocks * 2) {
          nativeNote = ` Native ${cfg.native.asset}: skipped blocks ${nFrom}–${to - cfg.maxBlocks} (too far behind).`;
          nFrom = to - cfg.maxBlocks + 1;
        }
        try {
          const scan = await scanNativeBlocks({
            url: cfg.publicNodeUrl,
            from: nFrom,
            to,
            minAmount: MIN_MOVE_USD / nativePrice,
            timeLimitMs: Number(optionalEnv("WHALES_NATIVE_SCAN_MINUTES") ?? cfg.native.scan?.minutes ?? 12) * 60_000,
            batch: cfg.native.scan?.batch,
            parallel: cfg.native.scan?.parallel,
            pauseMs: cfg.native.scan?.pauseMs,
            userAgent: "DefiBlaze (defiblaze.online)",
          });
          transfersRead += scan.txsRead;
          for (const x of scan.moves) raw.push({ id: x.id, block: x.block, time: x.time, tx: x.tx, asset: cfg.native.asset, amount: x.amount, usd: x.amount * nativePrice, from: x.from, to: x.to });
          state.nativeBlock = scan.lastBlock;
          state.nativeFailures = 0;
          nativeNote = ` Native ${cfg.native.asset}: blocks ${nFrom}–${scan.lastBlock} (${scan.blocksRead} blocks, ${scan.txsRead} txs, ${scan.moves.length} moves, ${scan.requests} requests, ${scan.throttled} throttled).`;
        } catch (e) {
          state.nativeFailures = failures + 1;
          const message = e instanceof Error ? e.message : String(e);
          state.errors = [{ at: now.toISOString(), message: `native ${cfg.native.asset}: ${message}`.slice(0, 500) }, ...state.errors].slice(0, 20);
          nativeNote = ` Native ${cfg.native.asset} failed (${message}).`;
        }
      }
      console.log(nativeNote.trim());
    } else if (cfg.native.enabled) {
      // Native coin on Alchemy (native transfers have no log).
      const minNative = MIN_MOVE_USD / nativePrice;
      let pageKey: string | undefined;
      do {
        const r = await alchemy.call<{ transfers: { uniqueId: string; hash: string; blockNum: string; from: string; to: string | null; value: number | null; metadata?: { blockTimestamp?: string } }[]; pageKey?: string }>(
          "alchemy_getAssetTransfers",
          [{ fromBlock: hex(from), toBlock: hex(to), category: ["external"], excludeZeroValue: true, withMetadata: true, ...(pageKey ? { pageKey } : {}) }],
        );
        transfersRead += r.transfers.length;
        for (const x of r.transfers) {
          if (!x.to || x.value === null || x.value < minNative) continue;
          raw.push({ id: x.uniqueId, block: parseInt(x.blockNum, 16), time: x.metadata?.blockTimestamp ?? null, tx: x.hash, asset: cfg.native.asset, amount: x.value, usd: x.value * nativePrice, from: x.from.toLowerCase(), to: x.to.toLowerCase() });
        }
        pageKey = r.pageKey;
      } while (pageKey);
    }

    // ---------------------------------------------------------------- labels, contracts, times
    const exchanges = loadExchangeLabels(chain);
    const ends = [...new Set(raw.flatMap((m) => [m.from, m.to]))].filter((a) => a !== ZERO_ADDRESS);
    const isContract = new Map<string, boolean>();
    await mapLimit(ends, 6, async (a) => isContract.set(a, (await pn.call<string>("eth_getCode", [a, "latest"])) !== "0x"));

    const missing = [...new Set(raw.filter((m) => !m.time).map((m) => m.block))];
    const blockTime = new Map<number, string>();
    await mapLimit(missing, 6, async (n) => {
      const b = await pn.call<{ timestamp: string }>("eth_getBlockByNumber", [hex(n), false]);
      blockTime.set(n, new Date(parseInt(b.timestamp, 16) * 1000).toISOString());
    });

    const fresh: Move[] = [];
    for (const m of raw) {
      const fromExchange = exchanges.get(m.from) ?? null;
      const toExchange = exchanges.get(m.to) ?? null;
      const move: Move = {
        ...m,
        chain,
        time: m.time ? new Date(m.time).toISOString() : blockTime.get(m.block)!,
        fromExchange,
        toExchange,
        fromContract: isContract.get(m.from) ?? false,
        toContract: isContract.get(m.to) ?? false,
        kind: classifyMove({ from: m.from, to: m.to, fromExchange, toExchange }),
      };
      if (isWhaleMove(move)) fresh.push(move);
    }

    // ---------------------------------------------------------------- wallets
    const wallets = new Map((readData(DIR, `${chain}_wallets.json`, WalletsSchema) ?? []).map((w) => [w.address, w]));
    const lastMove = new Map<string, string>();
    for (const m of fresh)
      for (const a of [m.from, m.to])
        if (a !== ZERO_ADDRESS && !exchanges.has(a) && !isContract.get(a) && (lastMove.get(a) ?? "") < m.time) lastMove.set(a, m.time);
    const toValue = [...lastMove.keys()].filter((a) => {
      const w = wallets.get(a);
      return !w || now.getTime() - Date.parse(w.valuedAt) > REVALUE_MS;
    });
    await mapLimit(toValue, 4, async (a) => {
      const balances = (await evmBalances(pn, cfg, a)).map((b) => ({ ...b, usd: b.amount * (b.asset === cfg.native.asset ? nativePrice : price.get(cfg.tokens.find((t) => t.asset === b.asset)!.cmcId)!) }));
      const kept = balances.filter((b) => b.usd >= 1).sort((x, y) => y.usd - x.usd);
      const valueUsd = kept.reduce((s, b) => s + b.usd, 0);
      wallets.set(a, { chain, address: a, valueUsd, tier: tierOf(valueUsd), balances: kept, valuedAt: now.toISOString(), lastMoveAt: lastMove.get(a)! });
    });
    for (const [a, t] of lastMove) {
      const w = wallets.get(a);
      if (w && w.lastMoveAt < t) w.lastMoveAt = t;
    }

    // ---------------------------------------------------------------- write
    const cutMoves = new Date(now.getTime() - MOVES_KEEP_DAYS * 86400_000).toISOString();
    const byId = new Map((readData(DIR, `${chain}_moves.json`, MovesSchema) ?? []).map((m) => [m.id, m]));
    for (const m of fresh) byId.set(m.id, m);
    const moves = [...byId.values()].filter((m) => m.time >= cutMoves).sort((a, b) => b.block - a.block || b.usd - a.usd).slice(0, MAX_MOVES);
    const cutWallets = new Date(now.getTime() - WALLETS_KEEP_DAYS * 86400_000).toISOString();
    const walletRows: Wallet[] = [...wallets.values()].filter((w) => w.lastMoveAt >= cutWallets).sort((a, b) => b.valueUsd - a.valueUsd);

    writeData(DIR, `${chain}_moves.json`, MovesSchema, moves);
    writeData(DIR, `${chain}_wallets.json`, WalletsSchema, walletRows);
    state.lastBlock = to;
    state.updatedAt = now.toISOString();
    state.lastRun = { fromBlock: from, toBlock: to, transfersRead, movesKept: fresh.length, walletsValued: toValue.length, alchemyCu: alchemy.stats.cu, publicNodeCalls: pn.stats.calls };
    writeData(DIR, `${chain}_state.json`, WhaleStateSchema, state);
    console.log(
      `Read ${transfersRead} transfers, kept ${fresh.length} moves ≥ $${MIN_MOVE_USD / 1e6}M (${raw.length - fresh.length} contract-to-contract dropped), valued ${toValue.length} wallets. Alchemy ${alchemy.stats.cu} CU, PublicNode ${pn.stats.calls} calls.`,
    );
  } catch (e) {
    state.nativeBlock = nativeBlockBefore;
    const message = (e instanceof Error ? e.message : String(e)).split(alchemyKey).join("***");
    state.errors = [{ at: now.toISOString(), message: message.slice(0, 500) }, ...state.errors].slice(0, 20);
    writeData(DIR, `${chain}_state.json`, WhaleStateSchema, state);
    throw new Error(message);
  }
}
