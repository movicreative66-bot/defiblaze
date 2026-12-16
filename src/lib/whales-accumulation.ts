/**
 * Whale tracking, phase W4: daily balance snapshots, accumulation over 7 and 30 days, exchange flows per day and
 * repeated moves. Data contract and pure rules (scripts/whales-daily.ts writes the files, the site reads them).
 *
 * Accumulation compares amounts, not dollars, so a price change is never read as buying or selling; the change is
 * valued at today's price. Stablecoins are shown but never make a wallet "accumulating": holding more dollars is
 * not buying crypto. Signals are worded as possible ("posible acumulación"), never as confirmed trades.
 */
import { z } from "zod";
import { IsoDate, IsoDateTime } from "./schemas";
import { TierSchema, WHALE_CHAINS, type Move } from "./whales";

/** Stablecoins: tracked, but not counted for the accumulation signal. */
export const STABLECOINS: ReadonlySet<string> = new Set(["USDT", "USDC", "DAI", "FDUSD"]);
/** Wrapped coins counted as their coin when comparing (WETH is ETH, WBNB is BNB). */
export const SAME_ASSET: Readonly<Record<string, string>> = { WETH: "ETH", WBNB: "BNB" };
/** A change counts when it is worth at least this much and at least this share of what the wallet held before. */
export const SIGNAL_MIN_USD = 250_000;
export const SIGNAL_MIN_SHARE = 0.05;
export const SNAPSHOT_KEEP_DAYS = 35;
export const FLOWS_KEEP_DAYS = 90;

export const SnapshotSchema = z.object({
  date: IsoDate,
  chain: z.enum(WHALE_CHAINS),
  address: z.string(),
  balances: z.array(z.object({ asset: z.string(), amount: z.number() })),
});
export type Snapshot = z.infer<typeof SnapshotSchema>;
export const SnapshotsSchema = z.array(SnapshotSchema);

export const SIGNALS = ["accumulating", "distributing", "steady"] as const;
export type Signal = (typeof SIGNALS)[number];

const AssetChangeSchema = z.object({ asset: z.string(), amount: z.number(), usd: z.number() });
export type AssetChange = z.infer<typeof AssetChangeSchema>;

const WindowSchema = z.object({
  /** Date of the snapshot compared against (the closest one at least that many days old); null without history. */
  since: IsoDate.nullable(),
  /** Net change of the non-stablecoin assets, valued at today's price. */
  usd: z.number(),
  changes: z.array(AssetChangeSchema),
  signal: z.enum(SIGNALS),
});

export const AccumulationSchema = z.object({
  chain: z.enum(WHALE_CHAINS),
  address: z.string(),
  valueUsd: z.number(),
  tier: TierSchema.nullable(),
  d7: WindowSchema,
  d30: WindowSchema,
  /** Moves of at least MIN_MOVE_USD in the last 7 days, by direction. */
  moves7d: z.object({ toExchange: z.number().int(), fromExchange: z.number().int(), other: z.number().int(), exchanges: z.array(z.string()) }),
});
export type Accumulation = z.infer<typeof AccumulationSchema>;
export const AccumulationFileSchema = z.object({ updatedAt: IsoDateTime, rows: z.array(AccumulationSchema) });

export const FlowSchema = z.object({
  date: IsoDate,
  chain: z.enum(WHALE_CHAINS),
  exchange: z.string(),
  asset: z.string(),
  /** Sent to the exchange (possible sale) and withdrawn from it (possible accumulation), in moves of $1M or more. */
  inUsd: z.number(),
  outUsd: z.number(),
  inCount: z.number().int(),
  outCount: z.number().int(),
});
export type Flow = z.infer<typeof FlowSchema>;
export const FlowsSchema = z.array(FlowSchema);

const base = (asset: string) => SAME_ASSET[asset] ?? asset;

/** Total amount per asset (wrapped coins merged with their coin). */
function amounts(balances: { asset: string; amount: number }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of balances) m.set(base(b.asset), (m.get(base(b.asset)) ?? 0) + b.amount);
  return m;
}

/**
 * Change between two snapshots of one wallet. `price` gives today's USD price per asset (wrapped coins by their
 * coin's symbol). Assets without a price are left out.
 */
export function compareSnapshots(
  before: { balances: { asset: string; amount: number }[] } | null,
  now: { balances: { asset: string; amount: number }[] },
  price: (asset: string) => number | undefined,
): { usd: number; changes: AssetChange[]; signal: Signal } {
  if (!before) return { usd: 0, changes: [], signal: "steady" };
  const a = amounts(before.balances);
  const b = amounts(now.balances);
  const changes: AssetChange[] = [];
  let usd = 0;
  let beforeUsd = 0;
  for (const asset of new Set([...a.keys(), ...b.keys()])) {
    const p = price(asset);
    if (p === undefined) continue;
    const d = (b.get(asset) ?? 0) - (a.get(asset) ?? 0);
    if (Math.abs(d * p) >= 1) changes.push({ asset, amount: d, usd: d * p });
    if (!STABLECOINS.has(asset)) {
      usd += d * p;
      beforeUsd += (a.get(asset) ?? 0) * p;
    }
  }
  changes.sort((x, y) => Math.abs(y.usd) - Math.abs(x.usd));
  const big = Math.abs(usd) >= SIGNAL_MIN_USD && Math.abs(usd) >= SIGNAL_MIN_SHARE * Math.max(beforeUsd, 1);
  return { usd, changes, signal: !big ? "steady" : usd > 0 ? "accumulating" : "distributing" };
}

/** The newest snapshot at least `days` days older than `today` (dates as yyyy-mm-dd). */
export function snapshotBefore<T extends { date: string }>(rows: T[], today: string, days: number): T | null {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86400_000).toISOString().slice(0, 10);
  let best: T | null = null;
  for (const r of rows) if (r.date <= limit && (!best || r.date > best.date)) best = r;
  return best;
}

/**
 * Exchange inflows and outflows per day, exchange and asset, from moves. A move between two exchanges counts on both;
 * a move between two wallets of the same exchange (internal reshuffle) counts on neither.
 */
export function exchangeFlows(moves: Move[]): Flow[] {
  const out = new Map<string, Flow>();
  const add = (m: Move, exchange: string, dir: "in" | "out") => {
    const date = m.time.slice(0, 10);
    const key = `${date}|${m.chain}|${exchange}|${m.asset}`;
    const f = out.get(key) ?? { date, chain: m.chain, exchange, asset: m.asset, inUsd: 0, outUsd: 0, inCount: 0, outCount: 0 };
    if (dir === "in") {
      f.inUsd += m.usd;
      f.inCount++;
    } else {
      f.outUsd += m.usd;
      f.outCount++;
    }
    out.set(key, f);
  };
  for (const m of moves) {
    if (m.fromExchange && m.fromExchange === m.toExchange) continue;
    if (m.toExchange) add(m, m.toExchange, "in");
    if (m.fromExchange) add(m, m.fromExchange, "out");
  }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date) || b.inUsd + b.outUsd - (a.inUsd + a.outUsd));
}

/** Repeated moves of one wallet in the given moves: how many went to exchanges, came from them, or neither. */
export function movesSummary(address: string, moves: Move[]): Accumulation["moves7d"] {
  const r = { toExchange: 0, fromExchange: 0, other: 0, exchanges: [] as string[] };
  const ex = new Set<string>();
  for (const m of moves) {
    if (m.from === address && m.toExchange) {
      r.toExchange++;
      ex.add(m.toExchange);
    } else if (m.to === address && m.fromExchange) {
      r.fromExchange++;
      ex.add(m.fromExchange);
    } else if (m.from === address || m.to === address) r.other++;
  }
  r.exchanges = [...ex].sort();
  return r;
}
