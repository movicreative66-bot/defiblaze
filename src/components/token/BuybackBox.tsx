import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { addDays } from "@/lib/dates";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import type { TokenData } from "@/lib/data";
import { Panel } from "../ui/Panel";

/**
 * Buybacks next to the burns (ASTER): USD the protocol spends buying its token (DefiLlama), in
 * tokens at each day's price, for the last day, 30 days and since buybacks started; and the last
 * 30 days bought back against burned (burned is exact, read on-chain).
 */
export async function BuybackBox({ data, symbol, note, locale }: { data: TokenData; symbol: string; note?: string; locale: AppLocale }) {
  const t = await getTranslations("buybackBox");
  const price = new Map(data.prices.map((p) => [p.date, p.price]));
  const days = data.protocol
    .filter((r) => r.buybacks != null && r.buybacks > 0)
    .map((r) => ({ date: r.date, usd: r.buybacks as number, tokens: price.has(r.date) ? (r.buybacks as number) / (price.get(r.date) as number) : 0 }));
  if (days.length === 0) return null;
  const last = days.at(-1)!;
  const since = days[0].date;
  const sum = (from: string) => days.filter((d) => d.date > from).reduce((a, d) => ({ usd: a.usd + d.usd, tokens: a.tokens + d.tokens }), { usd: 0, tokens: 0 });
  const d30 = sum(addDays(last.date, -30));
  const all = sum(addDays(since, -1));
  const burned30 = data.burns.filter((b) => b.date > addDays(last.date, -30) && b.date <= last.date).reduce((s, b) => s + (b.amount ?? 0), 0);
  const circ = data.market.circulatingSupply;
  const tk = (v: number) => `${formatCompact(v, locale)} ${symbol}`;

  const tiles = [
    { label: t("lastDay", { date: formatDay(last.date, locale, "medium") }), usd: last.usd, tokens: last.tokens, line: null },
    {
      label: t("last30"),
      usd: d30.usd,
      tokens: d30.tokens,
      line: circ > 0 ? t("perYearPct", { pct: formatPct(((d30.tokens / 30) * 365 * 100) / circ, locale, 2) }) : null,
    },
    { label: t("since", { date: formatDay(since, locale, "medium") }), usd: all.usd, tokens: all.tokens, line: t("perDay", { value: formatUsdCompact(all.usd / days.length, locale) }) },
  ];
  const max = Math.max(d30.tokens, burned30, 1);

  return (
    <Panel id="buyback-box" title={t("title", { symbol })} subtitle={t("subtitle", { symbol })}>
      <div className="grid gap-3 md:grid-cols-3">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
            <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{x.label}</p>
            <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-text">{formatUsdCompact(x.usd, locale)}</p>
            <p className="mt-1 text-[13px] tabular-nums text-muted">≈ {tk(x.tokens)}</p>
            {x.line ? <p className="mt-1.5 text-[12px] text-muted">{x.line}</p> : null}
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-2xl border border-border bg-surface-2/40 p-4 sm:p-5">
        <p className="text-[13px] font-semibold text-text">{t("vsTitle")}</p>
        <div className="mt-3 space-y-3 text-[12px]">
          {[
            { label: t("bought"), value: d30.tokens, approx: true, bg: "var(--chart-contrast)" },
            { label: t("burned"), value: burned30, approx: false, bg: "var(--blaze-gradient)" },
          ].map((r) => (
            <div key={r.label} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[170px_minmax(0,1fr)_120px]">
              <span className="text-muted">{r.label}</span>
              <span className="h-3 rounded-full bg-surface-2">
                <span className="block h-3 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.bg }} />
              </span>
              <span className="tabular-nums text-text sm:text-right">
                {r.approx ? "≈ " : ""}
                {tk(r.value)}
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-muted">{note ?? t("note")}</p>
    </Panel>
  );
}
