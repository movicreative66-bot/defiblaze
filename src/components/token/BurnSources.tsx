import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { addDays } from "@/lib/dates";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import type { BurnSources as BurnSourcesData } from "@/lib/schemas";
import { Panel } from "../ui/Panel";

type Split = { amount: number; unused: number; minted: number; other: number };

/**
 * Where the burned tokens come from (CAKE): emission that was never handed out and went back to
 * the burn wallet, emission minted straight to it, and buybacks and other products (the "real"
 * burn paid for with revenue). Totals for 30 days and since measuring started, and the last burns.
 */
export async function BurnSources({
  data,
  lastDay,
  symbol,
  price,
  locale,
}: {
  data: BurnSourcesData;
  lastDay: string;
  symbol: string;
  price: number;
  locale: AppLocale;
}) {
  const t = await getTranslations("burnSources");
  const sum = (from: string): Split =>
    data.burns
      .filter((b) => b.date > from && b.date <= lastDay)
      .reduce((a, b) => ({ amount: a.amount + b.amount, unused: a.unused + b.unused, minted: a.minted + b.minted, other: a.other + b.other }), {
        amount: 0,
        unused: 0,
        minted: 0,
        other: 0,
      });
  const since = data.burns[0]?.date ?? lastDay;
  const periods = [
    { key: "last30d", label: t("last30d"), s: sum(addDays(lastDay, -30)) },
    { key: "all", label: t("since", { date: formatDay(since, locale, "medium") }), s: sum(addDays(since, -1)) },
  ];
  const n = (v: number) => `${formatCompact(v, locale)} ${symbol}`;
  const pct = (v: number, total: number) => (total > 0 ? formatPct((v / total) * 100, locale, 1) : "—");
  const recent = data.burns.filter((b) => b.date <= lastDay).slice(-6).reverse();

  return (
    <Panel id="burn-sources" title={t("title")} subtitle={t("subtitle", { symbol })}>
      <div className="grid gap-3 md:grid-cols-2">
        {periods.map(({ key, label, s }) => (
          <div key={key} className="rounded-xl border border-border bg-surface-2/60 p-4">
            <p className="text-[12px] text-muted">{label}</p>
            <p className="mt-1 text-[13px] text-muted">
              {t("gross")} <span className="num font-semibold text-text">{n(s.amount)}</span>
            </p>
            <dl className="mt-3 space-y-2 text-[13px]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">{t("unused")}</dt>
                <dd className="num text-text/85">
                  {n(s.unused)} <span className="text-muted">· {pct(s.unused, s.amount)}</span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">{t("minted")}</dt>
                <dd className="num text-text/85">
                  {n(s.minted)} <span className="text-muted">· {pct(s.minted, s.amount)}</span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 rounded-lg bg-[color-mix(in_srgb,var(--color-blaze-2)_12%,transparent)] px-2 py-1.5">
                <dt className="font-medium text-text">{t("other")}</dt>
                <dd className="num font-semibold text-text">
                  {n(s.other)} <span className="font-normal text-muted">≈ {formatUsdCompact(s.other * price, locale)}</span>
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12.5px]">
          <caption className="mb-2 text-left text-[12px] text-muted">{t("recent")}</caption>
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1.5 font-medium">{t("date")}</th>
              <th className="py-1.5 text-right font-medium">{t("gross")}</th>
              <th className="py-1.5 text-right font-medium">{t("unusedShort")}</th>
              <th className="py-1.5 text-right font-medium">{t("mintedShort")}</th>
              <th className="py-1.5 text-right font-medium">{t("otherShort")}</th>
            </tr>
          </thead>
          <tbody className="num">
            {recent.map((b) => (
              <tr key={b.txHash} className="border-t border-border/60">
                <td className="py-1.5">
                  <a href={`https://bscscan.com/tx/${b.txHash}`} target="_blank" rel="noopener noreferrer" className="text-text hover:underline">
                    {formatDay(b.date, locale, "medium")}
                  </a>
                </td>
                <td className="py-1.5 text-right text-text/85">{formatCompact(b.amount, locale)}</td>
                <td className="py-1.5 text-right text-muted">{formatCompact(b.unused, locale)}</td>
                <td className="py-1.5 text-right text-muted">{formatCompact(b.minted, locale)}</td>
                <td className="py-1.5 text-right font-medium text-text">{formatCompact(b.other, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-muted">{t("note")}</p>
    </Panel>
  );
}
