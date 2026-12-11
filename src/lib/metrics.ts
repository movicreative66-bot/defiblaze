/**
 * Metric definitions (SPEC §4). Pure functions: the build-kpis script and the mock data
 * generator both use them, and Phase 2 adds unit tests against them.
 */
import { addDays, daysBetween, lastFullUtcDay, yearOf } from "./dates";
import type {
  BurnRow,
  Change,
  ChangePeriod,
  Kpis,
  Market,
  PriceDailyRow,
  ProtocolDailyRow,
} from "./schemas";

export const PROJECTION_WINDOW_DAYS = 30;

/** Percent change; `null` when there is no usable previous value. */
export function pctChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export function change(current: number | null, previous: number | null, period: ChangePeriod): Change {
  return { pct: pctChange(current, previous), period };
}

/** Sum of programmatic burns per UTC day. Days with no recorded burn at all are absent. */
export function programmaticDailyTotals(burns: BurnRow[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of burns) {
    if (row.type !== "programmatic" || row.amount === null) continue;
    totals.set(row.date, (totals.get(row.date) ?? 0) + row.amount);
  }
  return totals;
}

/** Inclusive sum of daily totals between two days. Missing days count as 0 for the sum. */
export function sumDays(totals: Map<string, number>, from: string, to: string): number {
  let sum = 0;
  for (const [day, value] of totals) if (day >= from && day <= to) sum += value;
  return sum;
}

/** Último día UNI quemado: programmatic burns on `day`, compared with the day before. */
export function lastDayBurn(burns: BurnRow[], day: string) {
  const totals = programmaticDailyTotals(burns);
  const amount = totals.get(day) ?? 0;
  const previous = totals.get(addDays(day, -1)) ?? 0;
  return { amount, previous, change: change(amount, previous, "1d") };
}

/**
 * YTD quemado: programmatic burns from Jan 1 (UTC) of `day`'s year through `day`, or from
 * `measuredFrom` when daily data starts later that year.
 */
export function ytdBurn(burns: BurnRow[], day: string, measuredFrom?: string): { year: number; amount: number } {
  const year = yearOf(day);
  const jan1 = `${year}-01-01`;
  const from = measuredFrom && measuredFrom > jan1 ? measuredFrom : jan1;
  return { year, amount: sumDays(programmaticDailyTotals(burns), from, day) };
}

/** Total quemado: cumulative programmatic + one-time burns through `day`. */
export function totalBurn(burns: BurnRow[], day: string) {
  let programmatic = 0;
  let oneTime = 0;
  for (const row of burns) {
    if (row.amount === null || row.date > day) continue;
    if (row.type === "programmatic") programmatic += row.amount;
    else oneTime += row.amount;
  }
  return { programmatic, oneTime, total: programmatic + oneTime };
}

/**
 * Proyección anual = (sum of programmatic burns over the last `window` full days ÷ window) × 365.
 * The change compares it with the same projection computed on the prior window.
 */
export function annualProjection(burns: BurnRow[], day: string, window = PROJECTION_WINDOW_DAYS, measuredFrom?: string) {
  const totals = programmaticDailyTotals(burns);
  // With fewer measured days than the window, average only the measured ones.
  const measured = measuredFrom ? daysBetween(measuredFrom, day) + 1 : Infinity;
  const days = Math.max(1, Math.min(window, measured));
  const current = (sumDays(totals, addDays(day, -(days - 1)), day) / days) * 365;
  const previous =
    measured >= 2 * window
      ? (sumDays(totals, addDays(day, -(2 * window - 1)), addDays(day, -window)) / window) * 365
      : null;
  return { amount: current, previous, days, change: change(current, previous, "30d") };
}

/** Cobertura de tarifas = protocol fees ÷ swap fees over the same period. */
export function coverageRatio(protocolFees: number, swapFees: number): number | null {
  return swapFees > 0 ? protocolFees / swapFees : null;
}

export function coverageOverWindow(rows: ProtocolDailyRow[], from: string, to: string): number | null {
  let protocol = 0;
  let swap = 0;
  for (const r of rows) {
    if (r.date < from || r.date > to) continue;
    protocol += r.protocolFees ?? 0;
    swap += r.swapFees ?? 0;
  }
  return coverageRatio(protocol, swap);
}

export function priceOn(prices: PriceDailyRow[], day: string): number | null {
  for (let i = prices.length - 1; i >= 0; i--) if (prices[i].date === day) return prices[i].price;
  return null;
}

export interface BuildKpisInput {
  now: Date;
  burns: BurnRow[];
  protocol: ProtocolDailyRow[];
  prices: PriceDailyRow[];
  market: Market;
  /**
   * Last UTC day fully covered by the burn data. Defaults to yesterday (UTC); the KPI builder
   * passes an earlier day if the indexer has not closed yesterday yet.
   */
  asOfDay?: string;
  /** First day with daily burn data, when the history does not reach back to the mechanism's start. */
  measuredFrom?: string;
}

/** Computes every card on the page (kpis.json). */
export function buildKpis({ now, burns, protocol, prices, market, asOfDay, measuredFrom }: BuildKpisInput): Kpis {
  const yesterday = lastFullUtcDay(now);
  const day = asOfDay && asOfDay < yesterday ? asOfDay : yesterday;
  const last = lastDayBurn(burns, day);
  const ytd = ytdBurn(burns, day, measuredFrom);
  const total = totalBurn(burns, day);
  const projection = annualProjection(burns, day, PROJECTION_WINDOW_DAYS, measuredFrom);
  const jan1 = `${yearOf(day)}-01-01`;
  const closePrice = priceOn(prices, day);
  const w = PROJECTION_WINDOW_DAYS;
  const coverageNow = coverageOverWindow(protocol, addDays(day, -(w - 1)), day);
  const coveragePrev = coverageOverWindow(protocol, addDays(day, -(2 * w - 1)), addDays(day, -w));

  return {
    generatedAt: now.toISOString(),
    asOfDay: day,
    burn: {
      measuredFrom: measuredFrom && measuredFrom > jan1 ? measuredFrom : null,
      lastDay: {
        date: day,
        amount: last.amount,
        usd: closePrice === null ? null : last.amount * closePrice,
        change: last.change,
      },
      ytd: { year: ytd.year, amount: ytd.amount, usd: ytd.amount * market.price },
      total: {
        amount: total.total,
        programmatic: total.programmatic,
        oneTime: total.oneTime,
        usd: total.total * market.price,
      },
      projection: {
        windowDays: projection.days,
        amount: projection.amount,
        usd: projection.amount * market.price,
        pctOfCirculating:
          market.circulatingSupply > 0 ? (projection.amount / market.circulatingSupply) * 100 : null,
        change: projection.change,
      },
    },
    market: {
      price: { value: market.price, change: { pct: market.priceChange24hPct, period: "24h" } },
      volume24h: { value: market.volume24h, change: change(market.volume24h, market.volume24hPrev, "1d") },
      swapFees24h: {
        value: market.swapFees24h,
        change: change(market.swapFees24h, market.swapFees24hPrev, "1d"),
      },
      protocolFees24h: {
        value: market.protocolFees24h,
        change: change(market.protocolFees24h, market.protocolFees24hPrev, "1d"),
      },
      marketCap: { value: market.marketCap, change: { pct: market.marketCapChange24hPct, period: "24h" } },
      circulatingSupply: market.circulatingSupply,
    },
    coverage30d: { value: coverageNow, change: change(coverageNow, coveragePrev, "30d") },
  };
}
