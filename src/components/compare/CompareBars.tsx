"use client";

import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import type { CompareRow } from "@/lib/supply-compare";
import { TokenBadge } from "../ui/TokenBadge";

/**
 * Yearly supply change of each token as diverging bars (left = shrinking, right = growing), with
 * the daily issuance and burn and how much of the issuance the burn covers. A row without data for
 * the window says so.
 */
export function CompareBars({
  rows,
  current,
  large = false,
  scaleMax,
}: {
  rows: CompareRow[];
  current?: string;
  large?: boolean;
  /** Scale shared with rows shown elsewhere (pages of the comparison). */
  scaleMax?: number;
}) {
  const t = useTranslations("supplyCompare");
  const locale = useLocale() as AppLocale;
  const max = scaleMax ?? Math.max(...rows.map((r) => Math.abs(r.annualPct ?? 0)), 0.5);
  const pct = (v: number) => `${v >= 0 ? "+" : "−"}${formatPct(Math.abs(v), locale, 2)}`;
  const bar = large ? "h-4" : "h-3";
  const label = large ? "sm:grid-cols-[170px_minmax(0,1fr)]" : "sm:grid-cols-[140px_minmax(0,1fr)]";

  return (
    <>
      <div className={`mt-3 hidden gap-x-3 px-2 text-[11px] uppercase tracking-[0.12em] text-muted/80 sm:grid ${label}`} aria-hidden="true">
        <span />
        <span className="grid grid-cols-2">
          <span className="pr-2 text-right">← {t("shrinks")}</span>
          <span className="pl-2">{t("grows")} →</span>
        </span>
      </div>
      <ul className={`mt-2 ${large ? "space-y-4" : "space-y-3"}`}>
        {rows.map((r) => {
          const v = r.annualPct;
          const width = `${(Math.abs(v ?? 0) / max) * 100}%`;
          const up = (v ?? 0) > 0;
          return (
            <li key={r.id}>
              <a
                href={localePath(locale, r.id)}
                aria-current={r.id === current ? "page" : undefined}
                className={`grid items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2 ${label} ${r.id === current ? "bg-surface-2 ring-1 ring-border-strong" : ""}`}
              >
                <span className="flex items-center gap-2">
                  <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={large ? 32 : 26} />
                  <span className="min-w-0">
                    <span className={`block font-semibold text-text ${large ? "text-[15px]" : "text-[13px]"}`}>{r.symbol}</span>
                    <span className="block text-[11px] text-muted">{v === null ? t("noData") : t(up ? "inflationary" : "deflationary")}</span>
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="grid grid-cols-2 items-center">
                    <span className={`flex justify-end border-r border-border-strong ${bar}`}>
                      {v !== null && !up ? <span className={`${bar} rounded-l-full`} style={{ width, background: "var(--blaze-gradient)" }} /> : null}
                    </span>
                    <span className={`flex ${bar}`}>{v !== null && up ? <span className={`${bar} rounded-r-full`} style={{ width, background: r.color }} /> : null}</span>
                  </span>
                  {v === null ? (
                    <span className="mt-1.5 block text-[12px] text-muted">{t("noDataLine")}</span>
                  ) : (
                    <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-[12px] tabular-nums text-muted">
                      <span>
                        <span className={`font-semibold ${large ? "text-[17px]" : "text-[15px]"} ${up ? "text-text" : "text-blaze-3"}`}>{pct(v)}</span> {t("perYear")}
                      </span>
                      <span>
                        {r.inMeasured
                          ? t("perDay", {
                              issued: formatCompact(r.issuance, locale),
                              burned: formatCompact(r.burn, locale),
                              symbol: r.symbol,
                            })
                          : t("perDayOut", { burned: formatCompact(r.burn, locale), symbol: r.symbol })}
                      </span>
                      <span>
                        {r.coverage !== null ? t("coverage", { pct: formatPct(r.coverage, locale, r.coverage < 10 ? 2 : 1) }) : null}
                        {" · "}
                        {t("netUsd", { value: `${r.netUsd >= 0 ? "+" : "−"}${formatUsdCompact(Math.abs(r.netUsd), locale)}` })}
                      </span>
                    </span>
                  )}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}
