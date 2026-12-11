import type { Granularity, Grouped } from "@/lib/series";

export type RangeKey = "7d" | "14d" | "30d" | "90d" | "180d" | "1y" | "all";

const DAYS: Record<RangeKey, number | null> = {
  "7d": 7,
  "14d": 14,
  "30d": 30,
  "90d": 90,
  "180d": 180,
  "1y": 365,
  all: null,
};

/** For a plain daily series: index to start slicing from. */
export function dailyStart(length: number, range: RangeKey): number {
  const days = DAYS[range];
  return days === null ? 0 : Math.max(0, length - days);
}

/**
 * For pre-grouped data (SPEC §5.9): 7D/30D/90D read the daily set,
 * 1Y the weekly set and All the monthly set.
 */
export function pickGrouped<T extends { dates: string[] }>(
  data: Grouped<T>,
  range: RangeKey,
): { set: T; granularity: Granularity; start: number } {
  if (range === "1y") return { set: data.week, granularity: "week", start: 0 };
  if (range === "all") return { set: data.month, granularity: "month", start: 0 };
  return { set: data.day, granularity: "day", start: dailyStart(data.day.dates.length, range) };
}

export function from<T>(values: T[], start: number): T[] {
  return start === 0 ? values : values.slice(start);
}

export const GROUPED_RANGES: RangeKey[] = ["7d", "30d", "90d", "1y", "all"];
export const BURN_RANGES: RangeKey[] = ["14d", "30d", "90d", "180d", "all"];
