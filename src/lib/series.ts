/**
 * Shapes the raw daily data into compact, serializable chart payloads.
 * Runs at build time in Server Components; Client Components only receive these arrays.
 */
import { OTHERS_ID, chainInfo, sortByStackOrder } from "./chains";
import { addDays, dayRange, monthKey, weekStart, yearOf } from "./dates";
import { PROJECTION_WINDOW_DAYS, programmaticDailyTotals, sumDays } from "./metrics";
import type { BurnRow, ChainDailyRow, EthDayRow, EthState, PriceDailyRow, ProtocolDailyRow } from "./schemas";

export type Granularity = "day" | "week" | "month";

export interface ChainSeries {
  id: string;
  name: string;
  color: string;
  values: (number | null)[];
}

export interface Milestone {
  date: string;
  label: string;
}

// ---------- burn history ----------
export interface BurnHistoryData {
  dates: string[];
  chains: ChainSeries[];
  total: (number | null)[];
  price: (number | null)[];
  milestones: Milestone[];
}

export function buildBurnHistory(
  burns: BurnRow[],
  prices: PriceDailyRow[],
  lastDay: string,
  milestones: Milestone[],
): BurnHistoryData {
  const relevant = burns.filter((b) => b.date <= lastDay);
  if (relevant.length === 0) return { dates: [], chains: [], total: [], price: [], milestones: [] };
  const first = relevant.reduce((min, b) => (b.date < min ? b.date : min), relevant[0].date);
  const dates = dayRange(first, lastDay);
  const index = new Map(dates.map((d, i) => [d, i]));

  const byChain = new Map<string, (number | null)[]>();
  for (const row of relevant) {
    if (row.type !== "programmatic" || row.amount === null) continue;
    let values = byChain.get(row.chain);
    if (!values) {
      values = dates.map(() => null);
      byChain.set(row.chain, values);
    }
    const i = index.get(row.date)!;
    values[i] = (values[i] ?? 0) + row.amount;
  }

  const chains = sortByStackOrder([...byChain.keys()]).map((id) => {
    const info = chainInfo(id);
    return { id, name: info.name, color: info.color, values: byChain.get(id)! };
  });
  const total = dates.map((_, i) => {
    let sum: number | null = null;
    for (const c of chains) if (c.values[i] !== null) sum = (sum ?? 0) + (c.values[i] as number);
    return sum;
  });
  const priceMap = new Map(prices.map((p) => [p.date, p.price]));
  const price = dates.map((d) => priceMap.get(d) ?? null);

  return {
    dates,
    chains,
    total,
    price,
    milestones: milestones.filter((m) => m.date >= first && m.date <= lastDay),
  };
}

// ---------- burn by chain (last full day) ----------
export interface BurnByChainData {
  date: string;
  total: number;
  items: { id: string; name: string; color: string; amount: number; pct: number }[];
}

export function buildBurnByChain(burns: BurnRow[], day: string): BurnByChainData {
  const amounts = new Map<string, number>();
  for (const row of burns) {
    if (row.date !== day || row.type !== "programmatic" || row.amount === null) continue;
    amounts.set(row.chain, (amounts.get(row.chain) ?? 0) + row.amount);
  }
  const total = [...amounts.values()].reduce((a, b) => a + b, 0);
  const items = [...amounts.entries()]
    .map(([id, amount]) => {
      const info = chainInfo(id);
      return { id, name: info.name, color: info.color, amount, pct: total > 0 ? (amount / total) * 100 : 0 };
    })
    .sort((a, b) => b.amount - a.amount);
  return { date: day, total, items };
}

// ---------- projection ----------
export interface ProjectionData {
  year: number;
  lastDay: string;
  dates: string[];
  cumulative: (number | null)[];
  projected: (number | null)[];
  dailyRate: number;
  annual: number;
}

/** `measuredFrom`: first day with daily data; earlier days are left empty instead of drawn as zero. */
export function buildProjection(
  burns: BurnRow[],
  lastDay: string,
  windowDays = PROJECTION_WINDOW_DAYS,
  measuredFrom?: string | null,
): ProjectionData {
  const year = yearOf(lastDay);
  const totals = programmaticDailyTotals(burns);
  const dailyRate = sumDays(totals, addDays(lastDay, -(windowDays - 1)), lastDay) / windowDays;
  const dates = dayRange(`${year}-01-01`, `${year}-12-31`);
  let running = 0;
  let atLastDay = 0;
  const cumulative = dates.map((d) => {
    if (d > lastDay) return null;
    if (measuredFrom && d < measuredFrom) return null;
    running += totals.get(d) ?? 0;
    atLastDay = running;
    return running;
  });
  let k = 0;
  const projected = dates.map((d) => {
    if (d < lastDay) return null;
    return atLastDay + dailyRate * k++;
  });
  return { year, lastDay, dates, cumulative, projected, dailyRate, annual: dailyRate * 365 };
}

/**
 * Year-to-date line and projection from any daily series (tokens per day) and a given daily rate:
 * JUP's buybacks, CAKE's net burn. With `stepDays`, the running total only moves on those days
 * (CAKE: the days a weekly burn closed the week), so a week's emission does not show unburned.
 */
export function buildDailyProjection(
  daily: Map<string, number>,
  lastDay: string,
  dailyRate: number,
  stepDays?: Set<string>,
): ProjectionData {
  const year = yearOf(lastDay);
  const dates = dayRange(`${year}-01-01`, `${year}-12-31`);
  let running = 0;
  let pending = 0;
  let atLastDay = 0;
  const cumulative = dates.map((d) => {
    if (d > lastDay) return null;
    pending += daily.get(d) ?? 0;
    if (!stepDays || stepDays.has(d)) {
      running += pending;
      pending = 0;
    }
    atLastDay = running;
    return running;
  });
  let k = 0;
  const projected = dates.map((d) => (d < lastDay ? null : atLastDay + dailyRate * k++));
  return { year, lastDay, dates, cumulative, projected, dailyRate, annual: dailyRate * 365 };
}

// ---------- grouping helpers ----------
export interface Grouped<T> {
  day: T;
  week: T;
  month: T;
}

const DAY_WINDOW = 90; // 7D/30D/90D are sliced from this daily window
const WEEK_WINDOW = 53; // 1Y

function periodKey(day: string, g: Granularity): string {
  return g === "day" ? day : g === "week" ? weekStart(day) : monthKey(day);
}

/** Groups daily rows into periods. `reduce` receives the rows of one period in date order. */
function groupBy<R extends { date: string }, O>(
  rows: R[],
  g: Granularity,
  reduce: (rows: R[]) => O,
): { dates: string[]; values: O[]; partialLast: boolean; lastDay: string } {
  const keys: string[] = [];
  const buckets = new Map<string, R[]>();
  for (const r of rows) {
    const key = periodKey(r.date, g);
    let b = buckets.get(key);
    if (!b) {
      b = [];
      buckets.set(key, b);
      keys.push(key);
    }
    b.push(r);
  }
  const lastDay = rows.length ? rows[rows.length - 1].date : "";
  // The last week/month is partial unless the data ends on its final day.
  const partialLast =
    g === "week"
      ? lastDay !== "" && addDays(weekStart(lastDay), 6) !== lastDay
      : g === "month"
        ? lastDay !== "" && monthKey(addDays(lastDay, 1)) === monthKey(lastDay)
        : false;
  return { dates: keys, values: keys.map((k) => reduce(buckets.get(k)!)), partialLast, lastDay };
}

function windowed<R extends { date: string }>(rows: R[], g: Granularity, lastDay: string): R[] {
  if (g === "day") return rows.filter((r) => r.date > addDays(lastDay, -DAY_WINDOW) && r.date <= lastDay);
  if (g === "week") {
    const from = weekStart(addDays(lastDay, -(WEEK_WINDOW - 1) * 7));
    return rows.filter((r) => r.date >= from && r.date <= lastDay);
  }
  return rows.filter((r) => r.date <= lastDay);
}

const sum = (xs: (number | null)[]) => {
  let s: number | null = null;
  for (const x of xs) if (x !== null) s = (s ?? 0) + x;
  return s;
};
const lastNonNull = (xs: (number | null)[]) => {
  for (let i = xs.length - 1; i >= 0; i--) if (xs[i] !== null) return xs[i];
  return null;
};

// ---------- TVL & volume ----------
export interface TvlVolumeSet {
  dates: string[];
  tvl: (number | null)[];
  volume: (number | null)[];
  partialLast: boolean;
}

export function buildTvlVolume(rows: ProtocolDailyRow[], lastDay: string): Grouped<TvlVolumeSet> {
  const make = (g: Granularity): TvlVolumeSet => {
    const grouped = groupBy(windowed(rows, g, lastDay), g, (rs) => ({
      // TVL = last value of the period; volume = sum (SPEC §5.9).
      tvl: lastNonNull(rs.map((r) => r.tvl)),
      volume: sum(rs.map((r) => r.volume)),
    }));
    return {
      dates: grouped.dates,
      tvl: grouped.values.map((v) => v.tvl),
      volume: grouped.values.map((v) => v.volume),
      partialLast: grouped.partialLast,
    };
  };
  return { day: make("day"), week: make("week"), month: make("month") };
}

// ---------- fees & coverage ----------
export interface FeesSet {
  dates: string[];
  swapFees: (number | null)[];
  protocolFees: (number | null)[];
  coverage: (number | null)[];
  partialLast: boolean;
}

export function buildFees(rows: ProtocolDailyRow[], lastDay: string): Grouped<FeesSet> {
  // Coverage is only meaningful once protocol fees exist; start at the first non-zero day.
  const firstFee = rows.find((r) => (r.protocolFees ?? 0) > 0)?.date;
  const scoped = firstFee ? rows.filter((r) => r.date >= firstFee) : [];
  const make = (g: Granularity): FeesSet => {
    const grouped = groupBy(windowed(scoped, g, lastDay), g, (rs) => {
      const swap = sum(rs.map((r) => r.swapFees));
      const protocol = sum(rs.map((r) => r.protocolFees));
      return {
        swap,
        protocol,
        coverage: swap && protocol !== null ? protocol / swap : null,
      };
    });
    return {
      dates: grouped.dates,
      swapFees: grouped.values.map((v) => v.swap),
      protocolFees: grouped.values.map((v) => v.protocol),
      coverage: grouped.values.map((v) => v.coverage),
      partialLast: grouped.partialLast,
    };
  };
  return { day: make("day"), week: make("week"), month: make("month") };
}

// ---------- revenue (fees paid vs revenue kept) ----------
export interface RevenueTotals {
  /** Fees users paid and revenue the protocol kept (DefiLlama dailyFees / dailyRevenue), USD. */
  fees: number | null;
  revenue: number | null;
  days: number;
}

export interface RevenueData {
  monthly: { dates: string[]; fees: (number | null)[]; revenue: (number | null)[]; partialLast: boolean };
  last30d: RevenueTotals;
  last365d: RevenueTotals;
  allTime: RevenueTotals & { since: string | null };
}

/** Monthly fees vs revenue plus 30-day, 1-year and all-time totals, up to `lastDay`. */
export function buildRevenue(rows: ProtocolDailyRow[], lastDay: string): RevenueData | null {
  const scoped = rows.filter((r) => r.date <= lastDay && (r.swapFees !== null || r.protocolFees !== null));
  if (scoped.length === 0) return null;
  const totals = (rs: ProtocolDailyRow[]): RevenueTotals => ({
    fees: sum(rs.map((r) => r.swapFees)),
    revenue: sum(rs.map((r) => r.protocolFees)),
    days: rs.length,
  });
  const lastN = (n: number) => scoped.filter((r) => r.date > addDays(lastDay, -n));
  const grouped = groupBy(scoped, "month", (rs) => ({ fees: sum(rs.map((r) => r.swapFees)), revenue: sum(rs.map((r) => r.protocolFees)) }));
  return {
    monthly: {
      dates: grouped.dates,
      fees: grouped.values.map((v) => v.fees),
      revenue: grouped.values.map((v) => v.revenue),
      partialLast: grouped.partialLast,
    },
    last30d: totals(lastN(30)),
    last365d: totals(lastN(365)),
    // "Since" = first day with revenue (e.g. Uniswap only keeps fees since its fee switch).
    allTime: { ...totals(scoped), since: scoped.find((r) => (r.protocolFees ?? 0) > 0)?.date ?? scoped[0].date },
  };
}

// ---------- protocol fee trend ----------
export interface ProtocolFeeTrendData {
  dates: string[];
  fees: (number | null)[];
  ma7: (number | null)[];
}

/** Daily bars + 7-day average of protocol fees (default) or of USD spent on buybacks. */
export function buildProtocolFeeTrend(
  rows: ProtocolDailyRow[],
  lastDay: string,
  field: "protocolFees" | "buybacks" = "protocolFees",
): ProtocolFeeTrendData {
  const firstFee = rows.find((r) => (r[field] ?? 0) > 0)?.date;
  if (!firstFee) return { dates: [], fees: [], ma7: [] };
  const scoped = rows.filter((r) => r.date >= firstFee && r.date <= lastDay);
  const fees = scoped.map((r) => r[field] ?? null);
  const ma7 = fees.map((_, i) => {
    if (i < 6) return null;
    const window = fees.slice(i - 6, i + 1);
    if (window.some((v) => v === null)) return null;
    return (window as number[]).reduce((a, b) => a + b, 0) / 7;
  });
  return { dates: scoped.map((r) => r.date), fees, ma7 };
}

// ---------- volume by chain ----------
export interface VolumeByChainSet {
  dates: string[];
  series: ChainSeries[];
  partialLast: boolean;
}

export const TOP_CHAINS = 8;

export function buildVolumeByChain(rows: ChainDailyRow[], lastDay: string): Grouped<VolumeByChainSet> {
  // Top chains ranked by volume on the last full day (SPEC §5.11).
  const lastDayRows = rows.filter((r) => r.date === lastDay).sort((a, b) => b.volume - a.volume);
  const top = lastDayRows.slice(0, TOP_CHAINS).map((r) => r.chain);
  const topSet = new Set(top);

  // Pivot to one row per day with a volume per top chain + others.
  const byDay = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (r.date > lastDay) continue;
    let m = byDay.get(r.date);
    if (!m) {
      m = new Map();
      byDay.set(r.date, m);
    }
    const key = topSet.has(r.chain) ? r.chain : OTHERS_ID;
    m.set(key, (m.get(key) ?? 0) + r.volume);
  }
  const days = [...byDay.keys()].sort().map((date) => ({ date, m: byDay.get(date)! }));
  const ids = [...top, OTHERS_ID];

  const make = (g: Granularity): VolumeByChainSet => {
    const grouped = groupBy(windowed(days, g, lastDay), g, (rs) =>
      ids.map((id) => sum(rs.map((r) => r.m.get(id) ?? null))),
    );
    return {
      dates: grouped.dates,
      series: ids.map((id, j) => {
        const info = chainInfo(id);
        return { id, name: info.name, color: info.color, values: grouped.values.map((v) => v[j]) };
      }),
      partialLast: grouped.partialLast,
    };
  };
  return { day: make("day"), week: make("week"), month: make("month") };
}

// ---------- Ethereum: issuance vs burn ----------
export interface SupplyBalanceData {
  dates: string[];
  issuance: number[];
  burn: number[];
  /** issuance − burn (positive = supply grew). */
  net: number[];
  /** Burn of that day is an estimate (DefiLlama USD ÷ price), not summed block by block. */
  estimated: boolean[];
  /**
   * Batch tokens (CAKE): the day of each batch burn, when mint and burn of the week are both in.
   * The cumulative chart only uses these days; in between, the week's mint is not burned yet.
   */
  settled?: boolean[];
}

export interface SupplyWindow {
  key: "7d" | "30d" | "90d" | "1y";
  days: number;
  /** Average ETH per day. */
  issuance: number;
  burn: number;
  net: number;
  /** Net change over a year at this pace, as % of the current supply. */
  annualPct: number | null;
  /** Some days of the window use the estimated burn. */
  estimated: boolean;
}

/**
 * `batchBurns`: for tokens minted and burned in weekly batches (CAKE), a window measured from a
 * fixed date mixes a week's mint with a burn that has not happened yet. So each window runs
 * between the states right after two batch burns (a day whose burn is ≥ 2% of the supply): the
 * last one and the one closest to the window's start. Then issuance − burn over those days is the
 * real change of the circulating supply. The 7-day window is replaced by 90 days.
 */
export function buildSupplyBalance(
  rows: EthDayRow[],
  supply: number,
  batchBurns = false,
): { data: SupplyBalanceData; windows: SupplyWindow[] } {
  const usable = rows.filter((r) => r.issuance != null && r.burned != null).sort((a, b) => a.date.localeCompare(b.date));
  const data: SupplyBalanceData = {
    dates: usable.map((r) => r.date),
    issuance: usable.map((r) => r.issuance!),
    burn: usable.map((r) => r.burned!),
    net: usable.map((r) => r.issuance! - r.burned!),
    estimated: usable.map((r) => r.burnMethod !== "exact"),
  };
  const windows: SupplyWindow[] = [];
  const spans: [SupplyWindow["key"], number][] = batchBurns
    ? [["30d", 30], ["90d", 90], ["1y", 365]]
    : [["7d", 7], ["30d", 30], ["1y", 365]];
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const push = (key: SupplyWindow["key"], part: EthDayRow[]) => {
    const issuance = sum(part.map((r) => r.issuance!)) / part.length;
    const burn = sum(part.map((r) => r.burned!)) / part.length;
    const net = issuance - burn;
    windows.push({
      key,
      days: part.length,
      issuance,
      burn,
      net,
      annualPct: supply > 0 ? ((net * 365) / supply) * 100 : null,
      estimated: part.some((r) => r.burnMethod !== "exact"),
    });
  };

  if (!batchBurns) {
    for (const [key, n] of spans) if (usable.length >= n) push(key, usable.slice(-n));
    return { data, windows };
  }
  const anchors = usable.map((r, i) => (supply > 0 && r.burned! >= supply * 0.02 ? i : -1)).filter((i) => i >= 0);
  const anchorSet = new Set(anchors);
  data.settled = usable.map((_, i) => anchorSet.has(i));
  if (anchors.length === 0) return { data, windows };
  // Supply right after each row (issued − burned so far). Mints do not always land on the same
  // weekday, so a week can close with fresh emission still unburned: among the burns of a 14-day
  // stretch, the one that left the lowest supply is the settled point (same rule as the Radar).
  const level: number[] = [];
  usable.forEach((r, i) => level.push((i > 0 ? level[i - 1] : 0) + r.issuance! - r.burned!));
  const lowest = (xs: number[]) => xs.reduce((a, b) => (level[b] < level[a] ? b : a));
  const lastIdx = anchors.at(-1)!;
  const last = lowest(anchors.filter((a) => lastIdx - a < 14));
  for (const [key, n] of spans) {
    // Burns about n days before the settled end (and at least 80% of it); the lowest of them.
    const near = anchors.filter((a) => last - a >= n * 0.8 && Math.abs(last - a - n) <= 7);
    let best: number | null = near.length ? lowest(near) : null;
    if (best === null) {
      for (const a of anchors) {
        const d = last - a;
        if (d < n * 0.8) continue;
        if (best === null || Math.abs(d - n) < Math.abs(last - best - n)) best = a;
      }
    }
    if (best !== null) push(key, usable.slice(best + 1, last + 1));
  }
  return { data, windows };
}
// ---------- Ethereum: network fee thermometer ----------
export type GasLevel = "veryCheap" | "cheap" | "normal" | "expensive" | "veryExpensive";

export interface GasMeterData {
  block: number;
  time: string;
  baseFeeGwei: number;
  tipGwei: number;
  /** Where the current fee falls among the reference days' blocks (0–100). */
  percentile: number;
  level: GasLevel;
  /** Days the reference distribution comes from (up to 30, exact days only). */
  referenceDays: number;
  /** Average p10 / p50 / p90 of the base fee over those days (gwei). */
  p10: number;
  p50: number;
  p90: number;
  /** Cost in USD of a plain ETH transfer (21,000 gas) and of a typical DEX swap (~150,000 gas). */
  transferUsd: number | null;
  swapUsd: number | null;
}

export function buildGasMeter(rows: EthDayRow[], gasNow: EthState["gasNow"], price: number | null): GasMeterData | null {
  if (!gasNow) return null;
  const ref = rows.filter((r) => r.baseFeeDeciles).slice(-30);
  if (ref.length === 0) return null;
  // Average each decile over the reference days.
  const d = Array.from({ length: 9 }, (_, k) => ref.reduce((s, r) => s + r.baseFeeDeciles![k], 0) / ref.length);
  const fee = gasNow.baseFeeGwei;
  let percentile: number;
  if (fee <= d[0]) percentile = d[0] > 0 ? (fee / d[0]) * 10 : 0;
  else if (fee >= d[8]) percentile = Math.min(100, 90 + (d[8] > 0 ? ((fee - d[8]) / d[8]) * 10 : 10));
  else {
    let k = 0;
    while (k < 8 && fee > d[k + 1]) k++;
    percentile = 10 * (k + 1) + (d[k + 1] > d[k] ? ((fee - d[k]) / (d[k + 1] - d[k])) * 10 : 0);
  }
  const level: GasLevel =
    percentile < 20 ? "veryCheap" : percentile < 40 ? "cheap" : percentile < 60 ? "normal" : percentile < 80 ? "expensive" : "veryExpensive";
  const perGasUsd = price ? ((gasNow.baseFeeGwei + gasNow.tipGwei) / 1e9) * price : null;
  return {
    block: gasNow.block,
    time: gasNow.time,
    baseFeeGwei: gasNow.baseFeeGwei,
    tipGwei: gasNow.tipGwei,
    percentile,
    level,
    referenceDays: ref.length,
    p10: d[0],
    p50: d[4],
    p90: d[8],
    transferUsd: perGasUsd === null ? null : perGasUsd * 21_000,
    swapUsd: perGasUsd === null ? null : perGasUsd * 150_000,
  };
}
