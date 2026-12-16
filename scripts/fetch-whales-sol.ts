/**
 * Whale moves on Solana (phase W3). Solana has no event filter like eth_getLogs, and reading every block (≈18,000
 * every 2 hours at 40 CU each) does not fit the free plan, so the tracker watches chosen wallets:
 *  - the exchanges' Solana wallets (Binance and OKX proof-of-reserves lists) holding at least 1,000 SOL, and
 *  - the 20 largest holders of each tracked token that are ordinary wallets (owned by the System Program; pools and
 *    other program accounts are left out).
 * The watch list is rebuilt once a day (scripts/lib: data/whales/sol_watch.json). Each run, per watched wallet:
 * new signatures since the last one read; if there are any, its balances; and when a balance moved by at least
 * MIN_MOVE_USD (or there were only a few new transactions), those transactions, whose balance changes give the moves
 * (scripts/lib/whales-sol.ts). Everything on Alchemy's Solana RPC (PublicNode asks for a personal token on these
 * methods). A wallet that receives and sends the same amount between two runs, among many transactions, can be missed.
 * Usage: npm run fetch:whales-sol
 */
import { loadEnv, optionalEnv } from "./lib/env";
import { readData, writeData } from "./lib/io";
import { evmRpc, mapLimit } from "./lib/evm-rpc";
import { DIR, loadExchangeLabels, prices } from "./lib/whales-evm";
import { SYSTEM_PROGRAM, solanaTxMoves, type SolParsedTx } from "./lib/whales-sol";
import {
  ExchangeWalletsSchema,
  MIN_MOVE_USD,
  MOVES_KEEP_DAYS,
  MovesSchema,
  SolWatchSchema,
  WALLETS_KEEP_DAYS,
  WalletsSchema,
  WhaleStateSchema,
  classifyMove,
  isWhaleMove,
  tierOf,
  type Move,
  type SolWatch,
  type Wallet,
  type WhaleState,
} from "../src/lib/whales";

const CHAIN = "sol" as const;
// Mints checked with getTokenSupply (decimals 6 each) on 2026-12-16; CMC ids with a real quotes/latest call.
const TOKENS = [
  { asset: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", cmcId: 3408 },
  { asset: "USDT", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", cmcId: 825 },
  { asset: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", cmcId: 29210 },
  { asset: "PUMP", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", cmcId: 36507 },
] as const;
const SOL_CMC_ID = 5426;
const EXCHANGE_MIN_SOL = 1_000;
const WATCH_REBUILD_MS = 24 * 3600_000;
/** Transactions read per run at most (40 CU each); wallets left over keep their cursor for the next run. */
const MAX_TX_PER_RUN = 300;
/** A wallet with this many new transactions or fewer has them read even if its balances did not move much. */
const FEW_TX = 3;
const MAX_MOVES = 3_000;

type Rpc = ReturnType<typeof evmRpc>;
interface Sig {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown;
}

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** Accounts' lamports and owning program, 100 per request. */
async function accountsInfo(rpc: Rpc, addresses: string[]): Promise<Map<string, { lamports: number; owner: string } | null>> {
  const out = new Map<string, { lamports: number; owner: string } | null>();
  for (const part of chunks(addresses, 100)) {
    const r = await rpc.call<{ value: ({ lamports: number; owner: string } | null)[] }>("getMultipleAccounts", [part, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }]);
    part.forEach((a, i) => out.set(a, r.value[i]));
  }
  return out;
}

async function buildWatch(rpc: Rpc, previous: SolWatch | null): Promise<SolWatch> {
  const prev = new Map((previous?.wallets ?? []).map((w) => [w.address, w]));
  const wallets: SolWatch["wallets"] = [];
  const seen = new Set<string>();
  const push = (address: string, why: "exchange" | "holder", label: string) => {
    if (seen.has(address)) return;
    seen.add(address);
    const p = prev.get(address);
    wallets.push({ address, why, label, lastSignature: p?.lastSignature ?? null, balances: p?.balances ?? null, lastActivityAt: p?.lastActivityAt ?? null });
  };
  const exchangeRows = (readData(DIR, "exchange_wallets.json", ExchangeWalletsSchema) ?? []).filter((w) => w.chain === CHAIN);
  const info = await accountsInfo(rpc, exchangeRows.map((w) => w.address));
  for (const w of exchangeRows) if ((info.get(w.address)?.lamports ?? 0) / 1e9 >= EXCHANGE_MIN_SOL) push(w.address, "exchange", w.exchange);
  for (const t of TOKENS) {
    const largest = await rpc.call<{ value: { address: string }[] }>("getTokenLargestAccounts", [t.mint]);
    const accs = await rpc.call<{ value: ({ data: { parsed: { info: { owner: string } } } } | null)[] }>("getMultipleAccounts", [largest.value.map((x) => x.address), { encoding: "jsonParsed" }]);
    const owners = accs.value.map((a) => a?.data.parsed.info.owner).filter((o): o is string => !!o);
    const ownerInfo = await accountsInfo(rpc, owners);
    for (const o of owners) if (ownerInfo.get(o)?.owner === SYSTEM_PROGRAM) push(o, "holder", t.asset);
  }
  return { builtAt: new Date().toISOString(), wallets };
}

async function balancesOf(rpc: Rpc, address: string): Promise<{ asset: string; amount: number }[]> {
  const out = [{ asset: "SOL", amount: (await rpc.call<{ value: number }>("getBalance", [address])).value / 1e9 }];
  for (const t of TOKENS) {
    const r = await rpc.call<{ value: { account: { data: { parsed: { info: { tokenAmount: { uiAmount: number | null } } } } } }[] }>(
      "getTokenAccountsByOwner",
      [address, { mint: t.mint }, { encoding: "jsonParsed" }],
    );
    const amount = r.value.reduce((s, a) => s + (a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
    if (amount > 0) out.push({ asset: t.asset, amount });
  }
  return out;
}

async function main(): Promise<void> {
  loadEnv();
  const alchemyKey = optionalEnv("ALCHEMY_API_KEY");
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY is not set");
  if (!cmcKey) throw new Error("CMC_API_KEY is not set");
  const rpc = evmRpc("Alchemy", `https://solana-mainnet.g.alchemy.com/v2/${alchemyKey}`, { metered: true, timeoutMs: 90_000 });
  const state: WhaleState = readData(DIR, `${CHAIN}_state.json`, WhaleStateSchema) ?? { chain: CHAIN, lastBlock: null, updatedAt: null, lastRun: null, errors: [] };
  const now = new Date();
  try {
    const price = await prices(cmcKey, [SOL_CMC_ID, ...TOKENS.map((t) => t.cmcId)]);
    const usdOf: Record<string, number> = { SOL: price.get(SOL_CMC_ID)! };
    for (const t of TOKENS) usdOf[t.asset] = price.get(t.cmcId)!;
    const minAmount = Object.fromEntries(Object.entries(usdOf).map(([a, p]) => [a, MIN_MOVE_USD / p]));
    const mints = Object.fromEntries(TOKENS.map((t) => [t.mint, t.asset]));

    let watch = readData(DIR, "sol_watch.json", SolWatchSchema);
    if (!watch || now.getTime() - Date.parse(watch.builtAt) > WATCH_REBUILD_MS) {
      watch = await buildWatch(rpc, watch);
      console.log(`Watch list rebuilt: ${watch.wallets.length} wallets`);
    }

    // ------------------------------------------------------------ new signatures, balances, transactions to read
    const toRead = new Map<string, Sig>();
    let txBudget = MAX_TX_PER_RUN;
    let walletsValued = 0;
    let maxSlot = state.lastBlock ?? 0;
    let minSlot = Number.MAX_SAFE_INTEGER;
    for (const w of watch.wallets) {
      const page = await rpc.call<Sig[]>("getSignaturesForAddress", [w.address, { limit: w.lastSignature ? 1000 : 1, ...(w.lastSignature ? { until: w.lastSignature } : {}), commitment: "finalized" }]);
      if (page.length === 0) continue;
      const fresh = page.filter((s) => !s.err);
      const before = w.balances;
      const after = await balancesOf(rpc, w.address);
      walletsValued++;
      const moved = !before
        ? false
        : Object.keys(usdOf).some((a) => {
            const d = (after.find((b) => b.asset === a)?.amount ?? 0) - (before.find((b) => b.asset === a)?.amount ?? 0);
            return Math.abs(d) * usdOf[a] >= MIN_MOVE_USD;
          });
      // First read of a wallet only sets its cursor and balances.
      if (w.lastSignature && (moved || fresh.length <= FEW_TX)) {
        const wanted = fresh.filter((s) => !toRead.has(s.signature));
        if (wanted.length > txBudget) continue; // keep the cursor: read next run
        txBudget -= wanted.length;
        for (const s of wanted) toRead.set(s.signature, s);
      }
      w.lastSignature = page[0].signature;
      w.balances = after;
      if (page[0].blockTime) w.lastActivityAt = new Date(page[0].blockTime * 1000).toISOString();
      for (const s of page) {
        maxSlot = Math.max(maxSlot, s.slot);
        minSlot = Math.min(minSlot, s.slot);
      }
    }

    const txs: SolParsedTx[] = [];
    await mapLimit([...toRead.keys()], 4, async (sig) => {
      const tx = await rpc.call<SolParsedTx | null>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
      if (tx) txs.push(tx);
    });

    // ------------------------------------------------------------ moves
    const exchanges = loadExchangeLabels(CHAIN);
    const raw = txs.flatMap((tx) => solanaTxMoves(tx, mints, minAmount).map((d) => ({ tx, d })));
    const ends = [...new Set(raw.flatMap(({ d }) => [d.from, d.to]))];
    const ownerOf = await accountsInfo(rpc, ends);
    const isProgramOwned = (a: string) => {
      const i = ownerOf.get(a);
      return !!i && i.owner !== SYSTEM_PROGRAM;
    };
    const fresh: Move[] = [];
    for (const { tx, d } of raw) {
      const fromExchange = exchanges.get(d.from) ?? null;
      const toExchange = exchanges.get(d.to) ?? null;
      const move: Move = {
        id: `${tx.transaction.signatures[0]}:${d.asset}:${d.to}`,
        chain: CHAIN,
        block: tx.slot,
        time: new Date((tx.blockTime ?? now.getTime() / 1000) * 1000).toISOString(),
        tx: tx.transaction.signatures[0],
        asset: d.asset,
        amount: d.amount,
        usd: d.amount * usdOf[d.asset],
        from: d.from,
        to: d.to,
        fromExchange,
        toExchange,
        fromContract: isProgramOwned(d.from),
        toContract: isProgramOwned(d.to),
        kind: classifyMove({ from: d.from, to: d.to, fromExchange, toExchange }),
      };
      if (isWhaleMove(move)) fresh.push(move);
    }

    // ------------------------------------------------------------ write
    const cutMoves = new Date(now.getTime() - MOVES_KEEP_DAYS * 86400_000).toISOString();
    const byId = new Map((readData(DIR, `${CHAIN}_moves.json`, MovesSchema) ?? []).map((m) => [m.id, m]));
    for (const m of fresh) byId.set(m.id, m);
    const moves = [...byId.values()].filter((m) => m.time >= cutMoves).sort((a, b) => b.block - a.block || b.usd - a.usd).slice(0, MAX_MOVES);

    // Wallet values: the watched ordinary wallets (not the exchanges) with activity in the last 30 days.
    const cutWallets = new Date(now.getTime() - WALLETS_KEEP_DAYS * 86400_000).toISOString();
    const walletRows: Wallet[] = watch.wallets
      .filter((w) => w.why === "holder" && w.balances && w.lastActivityAt && w.lastActivityAt >= cutWallets)
      .map((w): Wallet => {
        const balances = w.balances!.map((b) => ({ ...b, usd: b.amount * usdOf[b.asset] })).filter((b) => b.usd >= 1).sort((a, b) => b.usd - a.usd);
        const valueUsd = balances.reduce((s, b) => s + b.usd, 0);
        return { chain: CHAIN, address: w.address, valueUsd, tier: tierOf(valueUsd), balances, valuedAt: now.toISOString(), lastMoveAt: w.lastActivityAt! };
      })
      .sort((a, b) => b.valueUsd - a.valueUsd);

    writeData(DIR, "sol_watch.json", SolWatchSchema, watch);
    writeData(DIR, `${CHAIN}_moves.json`, MovesSchema, moves);
    writeData(DIR, `${CHAIN}_wallets.json`, WalletsSchema, walletRows);
    state.lastBlock = maxSlot || null;
    state.updatedAt = now.toISOString();
    state.lastRun = {
      fromBlock: minSlot === Number.MAX_SAFE_INTEGER ? maxSlot : minSlot,
      toBlock: maxSlot,
      transfersRead: txs.length,
      movesKept: fresh.length,
      walletsValued,
      alchemyCu: rpc.stats.cu,
      publicNodeCalls: 0,
    };
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    console.log(
      `Watched ${watch.wallets.length} wallets (${walletsValued} active), read ${txs.length} transactions, kept ${fresh.length} moves ≥ $${MIN_MOVE_USD / 1e6}M. Alchemy ${rpc.stats.cu} CU.`,
    );
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).split(alchemyKey).join("***");
    state.errors = [{ at: now.toISOString(), message: message.slice(0, 500) }, ...state.errors].slice(0, 20);
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    throw new Error(message);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
