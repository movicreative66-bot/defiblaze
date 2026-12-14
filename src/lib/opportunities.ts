/**
 * Opportunities indicator (crypto and stocks): data contract (shared by scripts/fetch-opportunities.ts and the
 * site) plus the pure scoring rules. Sources and thresholds: docs/DATA_SOURCES.md.
 */
import { z } from "zod";
import { IsoDate, IsoDateTime } from "./schemas";

/** The four bases. A token is HOT when all four pass. */
/**
 * Tokens (DefiLlama/CoinGecko id) whose vesting schedule is over: no team, investor or treasury
 * tranche is left to unlock. What does not circulate sits in a DAO treasury that only moves by
 * vote, so the supply base passes for them. Each entry is checked by hand; sources in
 * docs/DATA_SOURCES.md ("Vesting terminado").
 */
export const VESTING_DONE: Record<string, { source: string }> = {
  // Final unlock on 2024-09-16; 100M UNI of the treasury burned in Dec 2025.
  uniswap: { source: "https://tokenomist.ai/uniswap/unlock-events" },
  // Team, investor and treasury vesting finished; the treasury moves only by DAO vote.
  "lido-dao": { source: "https://thedefiant.io/news/defi/lido-set-to-complete-final-token-unlock" },
};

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
  minHolderYield: 0.01,
  /** Supply: circulating ÷ max (or total) supply, a finished vesting (VESTING_DONE) or a net shrinking supply (netSupplyYear < 0). */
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
  /** Vesting finished (VESTING_DONE): the supply base passes even if the treasury keeps tokens out of circulation. */
  vestingDone: z.boolean().optional(),
  /**
   * Change of the circulating supply (issued − burned) over 52 weeks, measured on-chain by the site
   * (today only CAKE, from data/cake/cake_state.json). Negative = it burns more than it issues.
   */
  netSupplyYear: Num.nullable().optional(),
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

/* ---------------------------------------------------------------- Stocks ---------------------------------------------------------------- */

/** Stock bases: profitable, returns cash to shareholders, healthy debt, cheap vs its sector. */
export const STOCK_BASES = ["profit", "shareholder", "debt", "cheap"] as const;
export type StockBase = (typeof STOCK_BASES)[number];

/** Broad sectors from the SEC's SIC code (finance, insurance and real estate are left out). */
export const STOCK_SECTORS = ["tech", "health", "energy", "consumer", "staples", "industrial", "materials", "communication", "utilities", "other"] as const;
export type StockSector = (typeof STOCK_SECTORS)[number];

export const STOCK_RULES = {
  /** Shareholder: dividends + buybacks over the last 12 months ÷ market cap… */
  minShareholderYield: 0.02,
  /** …or the share count fell at least this much in a year. */
  minShareReduction: 0.01,
  /** Debt: net debt ÷ EBITDA below this (net cash always passes). */
  maxNetDebtEbitda: 3,
  /** Cheap: valuation score (percentile of P/E, EV/EBITDA and P/FCF in the sector, 0 = cheapest)… */
  maxCheapScore: 35,
  /** …and never a P/E above this, whatever the sector. */
  maxCheapPe: 30,
  minSectorPeers: 8,
  /** Safety filter. */
  minMarketCap: 2_000_000_000,
  /** Latest SEC figures older than this are stale. */
  maxReportAgeDays: 200,
  maxUniverse: 400,
} as const;

/** SIC code → broad sector, or null for finance, insurance and real estate (6000–6799). */
export function sectorForSic(sic: number | null): StockSector | null {
  if (sic === null || !Number.isFinite(sic)) return "other";
  const r = (a: number, b: number) => sic >= a && sic <= b;
  if (r(6000, 6799)) return null;
  if (r(1300, 1399) || r(2900, 2999)) return "energy";
  if (r(2830, 2836) || r(3841, 3851) || r(8000, 8099) || sic === 5122) return "health";
  if (r(3570, 3579) || r(3600, 3629) || r(3640, 3699) || r(3800, 3840) || r(3852, 3899) || r(7370, 7379)) return "tech";
  if (r(2000, 2199) || r(2840, 2844) || r(5400, 5499) || sic === 5912) return "staples";
  if (r(2200, 2399) || r(3630, 3639) || r(3710, 3716) || r(3900, 3999) || r(5200, 5399) || r(5500, 5911) || r(5913, 5999) || r(7000, 7299)) return "consumer";
  if (r(2700, 2799) || r(4800, 4899) || r(7800, 7999)) return "communication";
  if (r(4900, 4999)) return "utilities";
  if (r(1000, 1299) || r(1400, 1499) || r(2400, 2699) || r(2800, 2899) || r(3000, 3399)) return "materials";
  if (r(1500, 1799) || r(3400, 3569) || r(3580, 3599) || r(3700, 3799) || r(4000, 4799) || r(5000, 5199) || r(7300, 7369) || r(7380, 7399) || r(8700, 8799)) return "industrial";
  return "other";
}

export const StockItemSchema = z.object({
  /** Exchange ticker (stable key). */
  id: z.string(),
  name: z.string(),
  cik: z.number().int(),
  sector: z.enum(STOCK_SECTORS),
  /** Token whose price is used (CoinMarketCap). */
  token: z.object({ cmcId: z.number().int(), symbol: z.string(), issuer: z.string() }),
  logo: z.string().nullable(),
  price: Pos,
  change24hPct: Num.nullable(),
  spark: z.array(Pos),
  marketCap: Pos,
  enterpriseValue: Num,
  /** End of the latest SEC period used (trailing twelve months). */
  periodEnd: IsoDate,
  revenue: Pos,
  revenueGrowth: Num.nullable(),
  netIncome: Num,
  netMargin: Num,
  freeCashFlow: Num,
  ebitda: Num.nullable(),
  netDebt: Num,
  netDebtEbitda: Num.nullable(),
  dividends: Pos,
  buybacks: Pos,
  shareholderYield: Pos,
  sharesChange1y: Num.nullable(),
  pe: Num.nullable(),
  evEbitda: Num.nullable(),
  pFcf: Num.nullable(),
  valuationScore: Pos.nullable(),
  valuation: z.enum(VALUATIONS).nullable(),
  sectorPeers: z.number().int().nonnegative(),
  bases: z.object({ profit: z.boolean(), shareholder: z.boolean(), debt: z.boolean(), cheap: z.boolean() }),
  status: z.enum(STATUSES),
});
export type StockItem = z.infer<typeof StockItemSchema>;

export const StockOpportunitiesSchema = z.object({
  updatedAt: IsoDateTime,
  date: IsoDate,
  /** Companies with a tokenized stock on CoinMarketCap matched to an SEC filer. */
  candidates: z.number().int().nonnegative(),
  items: z.array(StockItemSchema),
  excluded: z.array(
    z.object({ id: z.string(), name: z.string(), reasons: z.array(z.enum(["financial", "noData", "stale", "marketCap", "priceCheck"])) }),
  ),
});
export type StockOpportunities = z.infer<typeof StockOpportunitiesSchema>;

/** HOT, one missing, two missing, or worse, from any set of four bases. */
export function statusFor(bases: Record<string, boolean>): Status {
  const missing = Object.values(bases).filter((on) => !on).length;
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

/**
 * Last snapshot of every asset the radar has analyzed (id → last day seen and its row, without the
 * 24 h line). Keeps each asset's page alive after it leaves the analysis, so links do not break.
 */
export const CryptoSeenSchema = z.record(z.string(), z.object({ lastSeen: IsoDate, item: CryptoItemSchema }));
export type CryptoSeen = z.infer<typeof CryptoSeenSchema>;
export const StockSeenSchema = z.record(z.string(), z.object({ lastSeen: IsoDate, item: StockItemSchema }));
export type StockSeen = z.infer<typeof StockSeenSchema>;
