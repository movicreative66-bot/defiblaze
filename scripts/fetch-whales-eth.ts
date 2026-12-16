/**
 * Whale moves on Ethereum (phase W1). Each run reads the blocks since the last run and keeps every transfer of
 * the tracked assets worth at least MIN_MOVE_USD, labels both ends with the exchanges' own wallet lists
 * (data/whales/exchange_wallets.json), classifies the move and values the wallets involved.
 *
 *  - ERC-20 transfers: `eth_getLogs` (Transfer event) on PublicNode, which returns a 2-hour range in one call
 *    and costs nothing. If PublicNode fails, Alchemy `alchemy_getAssetTransfers` filtered by contract.
 *  - Native ETH: Alchemy `alchemy_getAssetTransfers` (category external), ≈50 pages per 2 hours.
 *  - Prices: CoinMarketCap quotes/latest, one call for every asset (1 credit).
 *  - Wallet value: ETH balance + balanceOf of each tracked token, on PublicNode.
 *
 * A run that fails writes nothing but the error in eth_state.json, so the next run reads the same blocks again.
 * Sources and costs: docs/DATA_SOURCES.md ("Seguimiento de ballenas"). Usage: npm run fetch:whales-eth
 */
import { z } from "zod";
import { loadEnv, optionalEnv } from "./lib/env";
import { fetchJson } from "./lib/http";
import { readData, writeData } from "./lib/io";
import { evmRpc, mapLimit } from "./lib/evm-rpc";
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
} from "../src/lib/whales";

const DIR = "whales";
const CHAIN = "eth" as const;
/** Blocks per run when catching up (≈6 h); the first run reads the last 600 blocks (≈2 h). */
const MAX_BLOCKS = 1_800;
const FIRST_BLOCKS = 600;
/** Blocks left out at the tip so a reorg never changes what was stored. */
const CONFIRMATIONS = 3;
const LOG_CHUNK = 600;
/** A wallet is valued again only if its last valuation is older than this. */
const REVALUE_MS = 6 * 3600_000;
const MAX_MOVES = 6_000;

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

/** Tracked assets. Contracts, symbols and decimals checked on-chain (symbol(), decimals()) on 2026-12-15. */
const TOKENS = [
  { asset: "USDT", address: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6, cmcId: 825 },
  { asset: "USDC", address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6, cmcId: 3408 },
  { asset: "DAI", address: "0x6b175474e89094c44da98b954eedeac495271d0f", decimals: 18, cmcId: 4943 },
  { asset: "WETH", address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", decimals: 18, cmcId: 1027 },
  { asset: "WBTC", address: "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599", decimals: 8, cmcId: 3717 },
  { asset: "UNI", address: "0x1f9840a85d5af5bf1d1762f925bdaddc4201f984", decimals: 18, cmcId: 7083 },
  { asset: "LINK", address: "0x514910771af9ca656af840dff83e8264ecf986ca", decimals: 18, cmcId: 1975 },
] as const;
const ETH_CMC_ID = 1027;

const hex = (n: number) => `0x${n.toString(16)}`;
const units = (raw: bigint, decimals: number) => Number(raw) / 10 ** decimals;
const addr = (topic: string) => `0x${topic.slice(-40)}`.toLowerCase();

async function prices(apiKey: string): Promise<Map<number, number>> {
  const ids = [...new Set([ETH_CMC_ID, ...TOKENS.map((t) => t.cmcId)])];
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

async function main() {
  loadEnv();
  const alchemyKey = optionalEnv("ALCHEMY_API_KEY");
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY is not set");
  if (!cmcKey) throw new Error("CMC_API_KEY is not set");
  const alchemy = evmRpc("Alchemy", `https://eth-mainnet.g.alchemy.com/v2/${alchemyKey}`, { metered: true });
  const pn = evmRpc("PublicNode", "https://ethereum-rpc.publicnode.com", { timeoutMs: 120_000 });

  const state: WhaleState = readData(DIR, `${CHAIN}_state.json`, WhaleStateSchema) ?? {
    chain: CHAIN,
    lastBlock: null,
    updatedAt: null,
    lastRun: null,
    errors: [],
  };
  const now = new Date();
  try {
    const price = await prices(cmcKey);
    const ethPrice = price.get(ETH_CMC_ID)!;
    const latest = parseInt(await pn.call<string>("eth_blockNumber", []).catch(() => alchemy.call<string>("eth_blockNumber", [])), 16);
    const tip = latest - CONFIRMATIONS;
    const from = state.lastBlock === null ? tip - FIRST_BLOCKS + 1 : state.lastBlock + 1;
    const to = Math.min(tip, from + MAX_BLOCKS - 1);
    if (to < from) {
      console.log("No new blocks");
      return;
    }
    console.log(`Blocks ${from}–${to} (${to - from + 1})`);

    // ---------------------------------------------------------------- transfers
    const raw: RawMove[] = [];
    let transfersRead = 0;
    for (const t of TOKENS) {
      const minRaw = BigInt(Math.ceil((MIN_MOVE_USD / price.get(t.cmcId)!) * 10 ** Math.min(t.decimals, 6))) * 10n ** BigInt(Math.max(0, t.decimals - 6));
      for (let a = from; a <= to; a += LOG_CHUNK) {
        const b = Math.min(to, a + LOG_CHUNK - 1);
        let logs: { transactionHash: string; logIndex: string; blockNumber: string; topics: string[]; data: string }[];
        try {
          logs = await pn.call("eth_getLogs", [{ fromBlock: hex(a), toBlock: hex(b), address: t.address, topics: [TRANSFER_TOPIC] }]);
        } catch (e) {
          console.warn(`PublicNode getLogs ${t.asset} ${a}–${b} failed (${e instanceof Error ? e.message : e}); using Alchemy`);
          logs = await alchemyTokenLogs(alchemy, t.address, a, b);
        }
        transfersRead += logs.length;
        for (const l of logs) {
          if (l.topics.length < 3 || l.data.length < 66) continue;
          const value = BigInt(l.data.slice(0, 66));
          if (value < minRaw) continue;
          const amount = units(value, t.decimals);
          raw.push({
            id: `${l.transactionHash}:${parseInt(l.logIndex, 16)}`,
            block: parseInt(l.blockNumber, 16),
            time: null,
            tx: l.transactionHash,
            asset: t.asset,
            amount,
            usd: amount * price.get(t.cmcId)!,
            from: addr(l.topics[1]),
            to: addr(l.topics[2]),
          });
        }
      }
    }
    // Native ETH (Alchemy only: native transfers have no log).
    const minEth = MIN_MOVE_USD / ethPrice;
    let pageKey: string | undefined;
    do {
      const r = await alchemy.call<{ transfers: { uniqueId: string; hash: string; blockNum: string; from: string; to: string | null; value: number | null; metadata?: { blockTimestamp?: string } }[]; pageKey?: string }>(
        "alchemy_getAssetTransfers",
        [{ fromBlock: hex(from), toBlock: hex(to), category: ["external"], excludeZeroValue: true, withMetadata: true, ...(pageKey ? { pageKey } : {}) }],
      );
      transfersRead += r.transfers.length;
      for (const x of r.transfers) {
        if (!x.to || x.value === null || x.value < minEth) continue;
        raw.push({ id: x.uniqueId, block: parseInt(x.blockNum, 16), time: x.metadata?.blockTimestamp ?? null, tx: x.hash, asset: "ETH", amount: x.value, usd: x.value * ethPrice, from: x.from.toLowerCase(), to: x.to.toLowerCase() });
      }
      pageKey = r.pageKey;
    } while (pageKey);

    // ---------------------------------------------------------------- labels, contracts, times
    const exchanges = new Map<string, string>();
    for (const w of readData(DIR, "exchange_wallets.json", ExchangeWalletsSchema) ?? []) if (w.chain === CHAIN) exchanges.set(w.address, w.exchange);

    const ends = [...new Set(raw.flatMap((m) => [m.from, m.to]))].filter((a) => a !== ZERO_ADDRESS);
    const isContract = new Map<string, boolean>();
    await mapLimit(ends, 6, async (a) => isContract.set(a, (await pn.call<string>("eth_getCode", [a, hex(to)])) !== "0x"));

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
      const kind = classifyMove({ from: m.from, to: m.to, fromExchange, toExchange });
      const move: Move = {
        ...m,
        chain: CHAIN,
        time: m.time ? new Date(m.time).toISOString() : blockTime.get(m.block)!,
        fromExchange,
        toExchange,
        fromContract: isContract.get(m.from) ?? false,
        toContract: isContract.get(m.to) ?? false,
        kind,
      };
      if (isWhaleMove(move)) fresh.push(move);
    }

    // ---------------------------------------------------------------- wallets
    const prevWallets = readData(DIR, `${CHAIN}_wallets.json`, WalletsSchema) ?? [];
    const wallets = new Map(prevWallets.map((w) => [w.address, w]));
    const lastMove = new Map<string, string>();
    for (const m of fresh)
      for (const a of [m.from, m.to])
        if (a !== ZERO_ADDRESS && !exchanges.has(a) && !isContract.get(a) && (lastMove.get(a) ?? "") < m.time) lastMove.set(a, m.time);
    const toValue = [...lastMove.keys()].filter((a) => {
      const w = wallets.get(a);
      return !w || now.getTime() - Date.parse(w.valuedAt) > REVALUE_MS;
    });
    await mapLimit(toValue, 4, async (a) => {
      const eth = units(BigInt(await pn.call<string>("eth_getBalance", [a, "latest"])), 18);
      const balances = [{ asset: "ETH", amount: eth, usd: eth * ethPrice }];
      for (const t of TOKENS) {
        const r = await pn.call<string>("eth_call", [{ to: t.address, data: `0x70a08231${a.slice(2).padStart(64, "0")}` }, "latest"]);
        const amount = units(BigInt(r === "0x" ? 0 : r), t.decimals);
        if (amount > 0) balances.push({ asset: t.asset, amount, usd: amount * price.get(t.cmcId)! });
      }
      const kept = balances.filter((b) => b.usd >= 1).sort((x, y) => y.usd - x.usd);
      const valueUsd = kept.reduce((s, b) => s + b.usd, 0);
      wallets.set(a, { chain: CHAIN, address: a, valueUsd, tier: tierOf(valueUsd), balances: kept, valuedAt: now.toISOString(), lastMoveAt: lastMove.get(a)! });
    });
    for (const [a, t] of lastMove) {
      const w = wallets.get(a);
      if (w && w.lastMoveAt < t) w.lastMoveAt = t;
    }

    // ---------------------------------------------------------------- write
    const cutMoves = new Date(now.getTime() - MOVES_KEEP_DAYS * 86400_000).toISOString();
    const byId = new Map((readData(DIR, `${CHAIN}_moves.json`, MovesSchema) ?? []).map((m) => [m.id, m]));
    for (const m of fresh) byId.set(m.id, m);
    const moves = [...byId.values()].filter((m) => m.time >= cutMoves).sort((a, b) => b.block - a.block || b.usd - a.usd).slice(0, MAX_MOVES);
    const cutWallets = new Date(now.getTime() - WALLETS_KEEP_DAYS * 86400_000).toISOString();
    const walletRows: Wallet[] = [...wallets.values()].filter((w) => w.lastMoveAt >= cutWallets).sort((a, b) => b.valueUsd - a.valueUsd);

    writeData(DIR, `${CHAIN}_moves.json`, MovesSchema, moves);
    writeData(DIR, `${CHAIN}_wallets.json`, WalletsSchema, walletRows);
    state.lastBlock = to;
    state.updatedAt = now.toISOString();
    state.lastRun = { fromBlock: from, toBlock: to, transfersRead, movesKept: fresh.length, walletsValued: toValue.length, alchemyCu: alchemy.stats.cu, publicNodeCalls: pn.stats.calls };
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    console.log(
      `Read ${transfersRead} transfers, kept ${fresh.length} moves ≥ $${MIN_MOVE_USD / 1e6}M (${raw.length - fresh.length} contract-to-contract dropped), valued ${toValue.length} wallets. Alchemy ${alchemy.stats.cu} CU, PublicNode ${pn.stats.calls} calls.`,
    );
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).split(alchemyKey).join("***");
    state.errors = [{ at: now.toISOString(), message: message.slice(0, 500) }, ...state.errors].slice(0, 20);
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    throw new Error(message);
  }
}

/** Fallback for one token and block range: Alchemy's transfers, reshaped as Transfer logs. */
async function alchemyTokenLogs(alchemy: ReturnType<typeof evmRpc>, contract: string, a: number, b: number) {
  const out: { transactionHash: string; logIndex: string; blockNumber: string; topics: string[]; data: string }[] = [];
  let pageKey: string | undefined;
  do {
    const r = await alchemy.call<{ transfers: { uniqueId: string; hash: string; blockNum: string; from: string; to: string | null; rawContract: { value: string | null } }[]; pageKey?: string }>(
      "alchemy_getAssetTransfers",
      [{ fromBlock: hex(a), toBlock: hex(b), category: ["erc20"], contractAddresses: [contract], excludeZeroValue: true, ...(pageKey ? { pageKey } : {}) }],
    );
    for (const x of r.transfers) {
      if (!x.to || !x.rawContract.value) continue;
      const logIndex = x.uniqueId.split(":log:")[1] ?? "0";
      out.push({
        transactionHash: x.hash,
        logIndex: hex(Number(logIndex)),
        blockNumber: x.blockNum,
        topics: [TRANSFER_TOPIC, `0x${x.from.slice(2).padStart(64, "0")}`, `0x${x.to.slice(2).padStart(64, "0")}`],
        data: `0x${BigInt(x.rawContract.value).toString(16).padStart(64, "0")}`,
      });
    }
    pageKey = r.pageKey;
  } while (pageKey);
  return out;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
