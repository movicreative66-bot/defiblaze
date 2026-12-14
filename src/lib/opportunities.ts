/**
 * Crypto opportunities indicator: data contract (shared by scripts/fetch-opportunities.ts and the
 * site) plus the pure scoring rules. Sources and thresholds: docs/DATA_SOURCES.md.
 */
import { z } from "zod";
import { IsoDate, IsoDateTime } from "./schemas";

/** The four bases. A token is HOT when all four pass. */
export const BASES = ["revenue", "burn", "supply", "cheap"] as const;
export type Base = (typeof BASES)[number];

export const STATUSES = ["hot", "near", "watch", "none"] as const;
export type Status = (typeof STATUSES)[number];

export const VALUATIONS = ["veryUnder", "under", "fair", "expensive"] as const;
export type Valuation = (typeof VALUATIONS)[number];

/** Thresholds of each base (kept here so the page can print the same numbers it uses). */
export const RULES = {
  /** Revenue: at least this much per year (last 30 days × 365/30). A falling trend does not fail it. */
  minRevenueAnnual: 10_000_000,
  /** Burn/buyback: value returned to holders per year ÷ market cap. */
  minHolderYield: 0.02,
  /** Supply: circulating ÷ max (or total) supply. */
  minCirculatingRatio: 0.9,
  /** Cheap: valuation score (percentile of MC/Revenue and FDV/Revenue in the sector, 0 = cheapest)… */
  maxCheapScore: 35,
  /** …and never more than this MC/Revenue, whatever the sector. */
  maxCheapMcRev: 30,
  /** Sectors with fewer members than this are compared against the whole universe. */
  minSectorPeers: 8,
  /** Safety filter. */
  minMarketCap: 25_000_000,
  minVolume24h: 250_000,
  minAgeDays: 365,
  hackLookbackDays: 365,
  /** Universe size (largest market caps that pass the safety filter). */
  maxUniverse: 150,
} as const;

const Num = z.number().finite();
const Pos = z.number().finite().nonnegative();

export const CryptoItemSchema = z.object({
  /** CoinGecko id from DefiLlama (stable key). */
  id: z.string(),
  cmcId: z.number().int(),
  symbol: z.string(),
  name: z.string(),
  sector: z.string(),
  /** Page of this token on DefiBlaze, when it has one. */
  siteId: z.string().nullable(),
  /** Self-hosted logo path (/opp-logos/…), or null when the source has none. */
  logo: z.string().nullable().default(null),
  price: Pos,
  change24hPct: Num.nullable(),
  /** Hourly prices of the last 24 h (oldest first); empty when the source had none. */
  spark: z.array(Pos),
  marketCap: Pos,
  fdv: Pos.nullable(),
  volume24h: Pos,
  circulatingRatio: Pos.nullable(),
  /** Circulating supply growth measured over the last 30 days from our snapshots (null until 30 days exist). */
  unlock30d: Num.nullable(),
  revenue30d: Pos,
  revenuePrev30d: Pos,
  revenueAnnual: Pos,
  revenueTrend: Pos.nullable(),
  holdersAnnual: Pos,
  holderYield: Pos,
  mcRev: Pos.nullable(),
  fdvRev: Pos.nullable(),
  /** Valuation score 0–100 (0 = cheapest of its peers). */
  valuationScore: Pos.nullable(),
  valuation: z.enum(VALUATIONS).nullable(),
  /** Peers the valuation was ranked against: sector size, or 0 when the whole universe was used. */
  sectorPeers: z.number().int().nonnegative(),
  bases: z.object({ revenue: z.boolean(), burn: z.boolean(), supply: z.boolean(), cheap: z.boolean() }),
  status: z.enum(STATUSES),
});
export type CryptoItem = z.infer<typeof CryptoItemSchema>;

export const CryptoOpportunitiesSchema = z.object({
  updatedAt: IsoDateTime,
  date: IsoDate,
  candidates: z.number().int().nonnegative(),
  items: z.array(CryptoItemSchema),
  excluded: z.array(
    z.object({ id: z.string(), symbol: z.string(), name: z.string(), reasons: z.array(z.enum(["marketCap", "volume", "age", "hack"])) }),
  ),
});
export type CryptoOpportunities = z.infer<typeof CryptoOpportunitiesSchema>;

/** One row per UTC day: ids by status, for HOT of the week/month and entries/exits. */
export const OpportunityHistorySchema = z.array(
  z.object({ date: IsoDate, hot: z.array(z.string()), near: z.array(z.string()) }),
);
export type OpportunityHistory = z.infer<typeof OpportunityHistorySchema>;

/** Daily circulating supply snapshots (id → circulating), used to measure unlock pace. */
export const SupplySnapshotsSchema = z.array(z.object({ date: IsoDate, supply: z.record(z.string(), Pos) }));

export function statusFor(bases: Record<Base, boolean>): Status {
  const missing = BASES.filter((b) => !bases[b]).length;
  return missing === 0 ? "hot" : missing === 1 ? "near" : missing === 2 ? "watch" : "none";
}

export function valuationFor(score: number | null): Valuation | null {
  if (score === null) return null;
  return score <= 15 ? "veryUnder" : score <= 35 ? "under" : score <= 65 ? "fair" : "expensive";
}

/** Percentile rank (0–100) of `value` among `values` (lower value = lower rank). */
export function percentileRank(value: number, values: number[]): number {
  if (values.length <= 1) return 50;
  const below = values.filter((v) => v < value).length;
  const equal = values.filter((v) => v === value).length;
  return ((below + (equal - 1) / 2) / (values.length - 1)) * 100;
}

export interface Streak {
  id: string;
  days: number;
}

/** Ids that were HOT on at least one of the last `days` days, with how many days. */
export function hotWithin(history: OpportunityHistory, days: number): Streak[] {
  const recent = history.slice(-days);
  const count = new Map<string, number>();
  for (const row of recent) for (const id of row.hot) count.set(id, (count.get(id) ?? 0) + 1);
  return [...count].map(([id, d]) => ({ id, days: d })).sort((a, b) => b.days - a.days);
}

/**
 * In the list today but not on the first day of the window (entered), and the reverse (left).
 * `hot` follows HOT only; `listed` follows every token shown on the page (HOT or one base missing).
 */
export function movesWithin(history: OpportunityHistory, days: number, scope: "hot" | "listed" = "hot"): { entered: string[]; left: string[] } {
  if (history.length < 2) return { entered: [], left: [] };
  const ids = (r: OpportunityHistory[number]) => (scope === "hot" ? r.hot : [...r.hot, ...r.near]);
  const today = new Set(ids(history[history.length - 1]));
  const window = history.slice(-days - 1, -1);
  const before = new Set(window.flatMap(ids));
  const start = new Set(window[0] ? ids(window[0]) : []);
  return {
    entered: [...today].filter((id) => !start.has(id)),
    left: [...before].filter((id) => !today.has(id)),
  };
}
