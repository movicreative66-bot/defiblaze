/**
 * Whale tracking, phase W4. Each robot run:
 *  - exchange flows per day, exchange and asset from the moves files (data/whales/exchange_flows.json, 90 days);
 *  - once a day, a balance snapshot of the largest wallets (data/whales/snapshots.json, 35 days): on Ethereum and
 *    BNB Chain up to 300 tiered wallets per chain plus last week's, re-read on PublicNode (free); on Solana the
 *    balances the tracker already keeps for its watched holders (no new transactions means no change). Bitcoin has
 *    no per-address balances (see scripts/fetch-whales-btc.ts);
 *  - accumulation over 7 and 30 days and repeated moves for every snapshotted wallet (data/whales/accumulation.json).
 * Rules: src/lib/whales-accumulation.ts. Usage: npm run whales:daily
 */
import { loadEnv, optionalEnv } from "./lib/env";
import { readData, writeData } from "./lib/io";
import { evmRpc, mapLimit } from "./lib/evm-rpc";
import { BSC_WHALES, BTC_CMC_ID, ETH_WHALES, HYPE_WHALES, SOL_CMC_ID, SOL_TOKENS, XLM_CMC_ID } from "./lib/whales-chains";
import { DIR, evmBalances, prices, type EvmWhaleConfig } from "./lib/whales-evm";
import { MOVES_KEEP_DAYS, MovesSchema, SolWatchSchema, WalletsSchema, tierOf, type Move } from "../src/lib/whales";
import {
  AccumulationFileSchema,
  FLOWS_KEEP_DAYS,
  FlowsSchema,
  SNAPSHOT_KEEP_DAYS,
  SnapshotsSchema,
  compareSnapshots,
  exchangeFlows,
  movesSummary,
  snapshotBefore,
  type Accumulation,
  type Snapshot,
} from "../src/lib/whales-accumulation";

const PER_CHAIN = 300;
const PER_CHAIN_MAX = 400;
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

async function evmSnapshot(cfg: EvmWhaleConfig, today: string, recent: Snapshot[]): Promise<Snapshot[]> {
  const wallets = (readData(DIR, `${cfg.chain}_wallets.json`, WalletsSchema) ?? []).filter((w) => w.tier).sort((a, b) => b.valueUsd - a.valueUsd);
  const picked = new Set(wallets.slice(0, PER_CHAIN).map((w) => w.address));
  for (const s of recent) if (s.chain === cfg.chain && picked.size < PER_CHAIN_MAX) picked.add(s.address);
  const pn = evmRpc("PublicNode", cfg.publicNodeUrl, { timeoutMs: 60_000 });
  const out: Snapshot[] = [];
  await mapLimit([...picked], 4, async (address) => {
    out.push({ date: today, chain: cfg.chain, address, balances: await evmBalances(pn, cfg, address) });
  });
  console.log(`${cfg.chain}: snapshot of ${out.length} wallets (${pn.stats.calls} PublicNode calls)`);
  return out;
}

async function main(): Promise<void> {
  loadEnv();
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (!cmcKey) throw new Error("CMC_API_KEY is not set");
  const now = Date.now();
  const today = day(now);

  // Prices for every tracked asset, by symbol (wrapped coins are compared as their coin).
  const symbolId = new Map<string, number>([["ETH", 1027], ["BNB", 1839], ["SOL", SOL_CMC_ID], ["BTC", BTC_CMC_ID], ["HYPE", HYPE_WHALES.native.cmcId], ["XLM", XLM_CMC_ID]]);
  for (const cfg of [ETH_WHALES, BSC_WHALES]) for (const t of cfg.tokens) symbolId.set(t.asset, t.cmcId);
  for (const t of SOL_TOKENS) symbolId.set(t.asset, t.cmcId);
  const byId = await prices(cmcKey, [...new Set(symbolId.values())]);
  const price = (asset: string) => {
    const id = symbolId.get(asset);
    return id === undefined ? undefined : byId.get(id);
  };

  // ------------------------------------------------------------ exchange flows
  const moves: Move[] = (["eth", "bsc", "btc", "sol"] as const).flatMap((c) => readData(DIR, `${c}_moves.json`, MovesSchema) ?? []);
  // The oldest day in the moves files is cut in half by the 7-day window: only later days are recomputed.
  const firstFull = day(now - (MOVES_KEEP_DAYS - 1) * 86400_000);
  const fresh = exchangeFlows(moves).filter((f) => f.date >= firstFull);
  const keepFrom = day(now - FLOWS_KEEP_DAYS * 86400_000);
  const flows = [...(readData(DIR, "exchange_flows.json", FlowsSchema) ?? []).filter((f) => f.date < firstFull && f.date >= keepFrom), ...fresh].sort(
    (a, b) => b.date.localeCompare(a.date) || b.inUsd + b.outUsd - (a.inUsd + a.outUsd),
  );
  writeData(DIR, "exchange_flows.json", FlowsSchema, flows);
  console.log(`Exchange flows: ${fresh.length} rows for ${firstFull}…${today}, ${flows.length} kept`);

  // ------------------------------------------------------------ daily snapshot
  let snapshots = (readData(DIR, "snapshots.json", SnapshotsSchema) ?? []).filter((s) => s.date >= day(now - SNAPSHOT_KEEP_DAYS * 86400_000));
  if (!snapshots.some((s) => s.date === today)) {
    const recent = snapshots.filter((s) => s.date >= day(now - 7 * 86400_000));
    const taken: Snapshot[] = [];
    for (const cfg of [ETH_WHALES, BSC_WHALES, HYPE_WHALES]) taken.push(...(await evmSnapshot(cfg, today, recent)));
    const watch = readData(DIR, "sol_watch.json", SolWatchSchema);
    for (const w of watch?.wallets ?? []) if (w.why === "holder" && w.balances) taken.push({ date: today, chain: "sol", address: w.address, balances: w.balances });
    snapshots = [...snapshots, ...taken];
    writeData(DIR, "snapshots.json", SnapshotsSchema, snapshots.sort((a, b) => b.date.localeCompare(a.date) || a.chain.localeCompare(b.chain) || a.address.localeCompare(b.address)));
    console.log(`Snapshot ${today}: ${taken.length} wallets`);
  }

  // ------------------------------------------------------------ accumulation and repeated moves
  const since7 = new Date(now - 7 * 86400_000).toISOString();
  const history = new Map<string, Snapshot[]>();
  for (const s of snapshots) {
    const k = `${s.chain}:${s.address}`;
    history.set(k, [...(history.get(k) ?? []), s]);
  }
  const rows: Accumulation[] = [];
  for (const s of snapshots.filter((x) => x.date === today)) {
    const valueUsd = s.balances.reduce((sum, b) => sum + b.amount * (price(b.asset === "WETH" ? "ETH" : b.asset === "WBNB" ? "BNB" : b.asset) ?? 0), 0);
    const tier = tierOf(valueUsd);
    if (!tier) continue;
    const own = history.get(`${s.chain}:${s.address}`) ?? [];
    const window = (days: number) => {
      const before = snapshotBefore(own, today, days);
      return { since: before?.date ?? null, ...compareSnapshots(before, s, price) };
    };
    const recentMoves = moves.filter((m) => m.chain === s.chain && m.time >= since7);
    rows.push({ chain: s.chain, address: s.address, valueUsd, tier, d7: window(7), d30: window(30), moves7d: movesSummary(s.address, recentMoves) });
  }
  rows.sort((a, b) => Math.abs(b.d7.usd) - Math.abs(a.d7.usd) || b.valueUsd - a.valueUsd);
  writeData(DIR, "accumulation.json", AccumulationFileSchema, { updatedAt: new Date(now).toISOString(), rows });
  const count = (sig: string) => rows.filter((r) => r.d7.signal === sig).length;
  console.log(`Accumulation: ${rows.length} wallets, 7 days: ${count("accumulating")} accumulating, ${count("distributing")} distributing`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
