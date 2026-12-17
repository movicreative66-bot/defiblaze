/** OKX proof-of-reserves address archives (used by fetch-exchange-wallets.ts). */

/**
 * Archives to try, newest first: each listed archive, then lower versions of the same snapshot. On 2026-12-17 the page
 * listed por_csv_2026120300_V2, which answered 404, while _V1 downloaded fine.
 */
export function okxCandidates(listed: string[]): string[] {
  const out: string[] = [];
  for (const id of [...new Set(listed)].sort().reverse()) {
    const m = /^(por_csv_\d{10})_V(\d+)$/.exec(id);
    if (!m) continue;
    for (let v = Number(m[2]); v >= 1; v--) {
      const c = `${m[1]}_V${v}`;
      if (!out.includes(c)) out.push(c);
    }
  }
  return out;
}
