import { addDays } from "./dates";
import type { JupState, TrustDailySchema } from "./schemas";
import type { z } from "zod";

/**
 * Daily balance of a buyback trust, one value per UTC day from its first transaction to the last
 * reading: days without a transaction keep the previous balance; the latest on-chain snapshot
 * closes the series.
 */
export function buildTrustSeries(rows: z.infer<typeof TrustDailySchema>, state: JupState) {
  const byDay = new Map(rows.map((r) => [r.date, r.trust]));
  for (const [day, s] of Object.entries(state.snapshots)) if (!byDay.has(day)) byDay.set(day, s.trust);
  const days = [...byDay.keys()].sort();
  const dates: string[] = [];
  const balances: number[] = [];
  let value = 0;
  for (let d = days[0]; d && d <= days.at(-1)!; d = addDays(d, 1)) {
    value = byDay.get(d) ?? value;
    dates.push(d);
    balances.push(value);
  }
  return { dates, balances };
}
