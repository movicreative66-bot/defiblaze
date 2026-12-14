import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import type { DeflationRow } from "@/lib/supply-compare";
import { TokenBadge } from "../ui/TokenBadge";
import { Panel } from "../ui/Panel";

/**
 * Every coin that burns, ranked by the share of all its tokens already burned, with the value of
 * what was burned and the current pace per year.
 */
export async function DeflationRanking({ rows, locale }: { rows: DeflationRow[]; locale: AppLocale }) {
  const t = await getTranslations("deflationRanking");
  const max = Math.max(...rows.map((r) => r.burnedPct), 1);
  const pace = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatPct(Math.abs(v), locale, 2)}`;

  return (
    <Panel id="deflation-ranking" title={t("title")} subtitle={t("subtitle")} blaze>
      <div className="mt-1 hidden gap-x-4 px-2 text-[11px] uppercase tracking-[0.1em] text-muted/80 md:grid md:grid-cols-[28px_170px_minmax(0,1fr)_130px_150px]" aria-hidden="true">
        <span>#</span>
        <span>{t("coin")}</span>
        <span>{t("burnedShare")}</span>
        <span className="text-right">{t("burnedValue")}</span>
        <span className="text-right">{t("pace")}</span>
      </div>
      <ol className="mt-2 space-y-1">
        {rows.map((r, i) => (
          <li key={r.id}>
            <a
              href={localePath(locale, r.id)}
              className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2 md:grid-cols-[28px_170px_minmax(0,1fr)_130px_150px]"
            >
              <span className={`text-[15px] font-semibold tabular-nums ${i < 3 ? "text-blaze-3" : "text-muted"}`}>{i + 1}</span>
              <span className="flex items-center gap-2">
                <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={28} />
                <span>
                  <span className="block text-[14px] font-semibold text-text">{r.symbol}</span>
                  <span className="block text-[11px] text-muted">{r.name}</span>
                </span>
              </span>
              <span className="col-span-2 min-w-0 md:col-span-1">
                <span className="flex items-baseline justify-between gap-3 text-[12px] text-muted">
                  <span className="text-[17px] font-semibold tabular-nums text-text">{formatPct(r.burnedPct, locale, r.burnedPct < 10 ? 2 : 1)}</span>
                  <span className="tabular-nums">
                    {t("ofCreated", { burned: formatCompact(r.burned, locale), created: formatCompact(r.created, locale), symbol: r.symbol })}
                  </span>
                </span>
                <span className="mt-1.5 block h-2.5 rounded-full bg-surface-2">
                  <span className="block h-2.5 rounded-full" style={{ width: `${(r.burnedPct / max) * 100}%`, background: "var(--blaze-gradient)" }} />
                </span>
              </span>
              <span className="col-span-2 flex justify-between text-[13px] tabular-nums md:col-span-1 md:block md:text-right">
                <span className="text-muted md:hidden">{t("burnedValue")}</span>
                <span className="text-text">{formatUsdCompact(r.burnedUsd, locale)}</span>
              </span>
              <span className="col-span-2 flex justify-between text-[13px] tabular-nums md:col-span-1 md:block md:text-right">
                <span className="text-muted md:hidden">{t("pace")}</span>
                <span>
                  <span className={r.pacePct !== null && r.pacePct > 0 ? "text-text" : "text-blaze-3"}>{r.pacePct === null ? "—" : pace(r.pacePct)}</span>
                  <span className="block text-[11px] text-muted">{r.net ? t("paceNet") : t("paceBurn")}</span>
                </span>
              </span>
            </a>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[12px] leading-relaxed text-muted">{t("note")}</p>
    </Panel>
  );
}
