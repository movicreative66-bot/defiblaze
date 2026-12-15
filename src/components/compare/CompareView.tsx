"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import type { SupplyWindow } from "@/lib/series";
import type { CompareRow, CompareSeries } from "@/lib/supply-compare";
import { EChart } from "../charts/EChart";
import type { ChartOption } from "../charts/echarts-setup";
import type { RangeKey } from "../charts/ranges";
import { RangeTabs } from "../charts/RangeTabs";
import { baseOption, categoryXAxis, gridBase, legendBase, tooltipBase, tooltipHtml, tooltipIndex, valueYAxis } from "../charts/theme";
import { useChartFormat } from "../charts/useChartFormat";
import { Panel } from "../ui/Panel";
import { TokenBadge } from "../ui/TokenBadge";
import { CompareBars } from "./CompareBars";

type WindowKey = SupplyWindow["key"];
const WINDOWS: WindowKey[] = ["7d", "30d", "90d", "1y"];
const CHART_RANGES: RangeKey[] = ["30d", "90d", "1y"];
const CHART_DAYS: Record<string, number> = { "30d": 30, "90d": 90, "1y": 365 };

const ROTATE_MS = 8000;

/** Split into pages of at most 3, as even as possible (10 → 3, 3, 2, 2). */
function pagesOf<T>(xs: T[]): T[][] {
  const n = Math.max(1, Math.ceil(xs.length / 3));
  const out: T[][] = [];
  let i = 0;
  for (let p = 0; p < n; p++) {
    const size = Math.ceil((xs.length - i) / (n - p));
    out.push(xs.slice(i, i + size));
    i += size;
  }
  return out;
}

/**
 * The comparison bars and the cards below them, three coins at a time: they move on to the next
 * three every few seconds (not while the pointer or focus is on them) and
 * share the window selector. Bars keep one scale across pages so they can be compared.
 */
export function CompareRotator({ rowsByWindow }: { rowsByWindow: Record<WindowKey, CompareRow[]> }) {
  const t = useTranslations("comparePage");
  const locale = useLocale() as AppLocale;
  const [w, setW] = useState<WindowKey>("30d");
  const [page, setPage] = useState(0);
  const [hold, setHold] = useState(false);
  const rows = rowsByWindow[w];
  const pages = useMemo(() => pagesOf(rows), [rows]);
  const scaleMax = Math.max(...rows.map((r) => Math.abs(r.annualPct ?? 0)), 0.5);
  const current = pages[Math.min(page, pages.length - 1)] ?? [];

  // Swapping coins is not motion: it runs with reduced motion too (the fade-in is then off in CSS).
  useEffect(() => {
    if (hold || pages.length < 2) return;
    const id = window.setTimeout(() => setPage((p) => (p + 1) % pages.length), ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [hold, pages.length, page]);

  const go = (p: number) => setPage((p + pages.length) % pages.length);
  const signed = (v: number) => `${v >= 0 ? "+" : "−"}${formatPct(Math.abs(v), locale, 2)}`;
  const pager =
    pages.length > 1 ? (
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => go(page - 1)} aria-label={t("pagerPrev")} className="grid size-7 place-items-center rounded-full border border-border text-muted hover:text-text">
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <div className="flex gap-1.5">
          {pages.map((p, i) => (
            <button
              key={p.map((r) => r.id).join("-")}
              type="button"
              onClick={() => go(i)}
              aria-label={t("pagerGo", { coins: p.map((r) => r.symbol).join(", ") })}
              aria-current={i === page ? "true" : undefined}
              className={`h-1.5 rounded-full transition-all ${i === page ? "w-5 bg-blaze-3" : "w-1.5 bg-border-strong hover:bg-muted"}`}
            />
          ))}
        </div>
        <button type="button" onClick={() => go(page + 1)} aria-label={t("pagerNext")} className="grid size-7 place-items-center rounded-full border border-border text-muted hover:text-text">
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    ) : null;

  return (
    <div
      className="space-y-6"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocusCapture={() => setHold(true)}
      onBlurCapture={() => setHold(false)}
    >
      <Panel
        id="compare-bars"
        title={t("barsTitle")}
        subtitle={t("barsSubtitle")}
        actions={
          <RangeTabs
            options={WINDOWS}
            value={w}
            onChange={(r) => {
              setW(r as WindowKey);
              setPage(0);
            }}
            chartLabel={t("barsTitle")}
          />
        }
        blaze
      >
        <div key={`${w}-${page}`} className="fade-up" aria-live="polite">
          <CompareBars rows={current} large scaleMax={scaleMax} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-muted">{w === "7d" ? t("weekOnly") : t("pagerNote", { total: rows.length })}</p>
          {pager}
        </div>
      </Panel>

      <section aria-labelledby="compare-cards-title">
        <h2 id="compare-cards-title" className="sr-only">
          {t("cardsTitle")}
        </h2>
        <div key={`${w}-${page}`} className="grid gap-4 md:grid-cols-3">
          {current.map((r, i) => {
            const up = (r.annualPct ?? 0) > 0;
            const cov = r.coverage ?? 0;
            return (
              <article key={r.id} className="panel fade-up flex flex-col p-5" style={{ ["--d" as string]: `${i * 90}ms` }}>
                <div className="flex items-center gap-3">
                  <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={36} />
                  <div>
                    <p className="text-[16px] font-semibold text-text">{r.symbol}</p>
                    <p className="text-[12px] text-muted">{r.name}</p>
                  </div>
                  {r.annualPct !== null ? (
                    <span className={`ml-auto rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-medium ${up ? "text-text" : "text-blaze-3"}`}>
                      {t(up ? "inflationary" : "deflationary")}
                    </span>
                  ) : null}
                </div>
                <p className={`mt-5 text-[34px] font-semibold leading-none tracking-tight tabular-nums ${up ? "text-text" : "text-blaze-3"}`}>
                  {r.annualPct !== null ? signed(r.annualPct) : "—"}
                </p>
                <p className="mt-1 text-[12px] text-muted">{r.days > 0 ? t("perYearAt", { days: r.days }) : t("noWindow")}</p>
                {r.days > 0 ? (
                  <dl className="mt-5 space-y-2 text-[13px]">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t(r.kind === "issue" ? "issued" : "unlocked")}</dt>
                      <dd className="tabular-nums text-text">{r.inMeasured ? `+${formatCompact(r.issuance, locale)} ${r.symbol}` : t("unmeasured")}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t(r.outKind === "buyback" ? "bought" : "burned")}</dt>
                      <dd className="tabular-nums text-text">
                        −{formatCompact(r.burn, locale)} {r.symbol}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t("netUsd")}</dt>
                      <dd className="tabular-nums text-text">
                        {r.netUsd >= 0 ? "+" : "−"}
                        {formatUsdCompact(Math.abs(r.netUsd), locale)}
                      </dd>
                    </div>
                  </dl>
                ) : null}
                {r.coverage !== null ? (
                  <div className="mt-5">
                    <div className="flex justify-between text-[12px] text-muted">
                      <span>{t(r.kind === "issue" ? "coverage" : "coverageUnlocks")}</span>
                      <span className="tabular-nums text-text">{formatPct(cov, locale, cov < 10 ? 2 : 1)}</span>
                    </div>
                    {/* 0–200% scale: the mark in the middle is burn = what enters. */}
                    <div className="relative mt-2 h-2 rounded-full bg-surface-2">
                      <div className="h-2 rounded-full" style={{ width: `${Math.min(cov, 200) / 2}%`, background: "var(--blaze-gradient)" }} />
                      <div className="absolute inset-y-[-3px] left-1/2 w-px bg-text/60" aria-hidden="true" />
                    </div>
                    <p className="mt-1 text-right text-[11px] text-muted/80">{t("balance")}</p>
                  </div>
                ) : null}
                <p className="mt-4 text-[12px] leading-relaxed text-muted">{r.kind === "issue" ? t(`method.${r.id}`) : t(`note.${r.note}`)}</p>
                <a href={localePath(locale, r.id)} className="mt-auto inline-flex items-center gap-1 pt-5 text-[13px] font-medium text-blaze-2 hover:text-text">
                  {t("open", { symbol: r.symbol })}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </a>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/**
 * Cumulative change of each token's supply as % of its supply, starting at 0 on the first day of
 * the range. Batch tokens (CAKE) only plot the days a weekly burn closed the week.
 */
export function CompareCumulative({ series }: { series: CompareSeries[] }) {
  const t = useTranslations("comparePage");
  const locale = useLocale() as AppLocale;
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("90d");

  const option = useMemo<ChartOption | null>(() => {
    if (series.length === 0) return null;
    const last = series.map((s) => s.dates.at(-1) ?? "").sort().at(-1) ?? "";
    const all = [...new Set(series.flatMap((s) => s.dates))].sort().filter((d) => d <= last);
    const dates = all.slice(Math.max(0, all.length - CHART_DAYS[range]));
    if (dates.length === 0) return null;
    const lines = series.map((s) => {
      const idx = new Map(s.dates.map((d, i) => [d, i]));
      let sum = 0;
      let base: number | null = null;
      const values: (number | null)[] = dates.map((d) => {
        const i = idx.get(d);
        if (i === undefined) return null;
        sum += s.net[i];
        // CAKE: only the days a weekly burn closed the week; the line starts at 0 on the first one.
        if (s.settled && !s.settled[i]) return null;
        if (base === null) base = sum;
        return ((sum - base) / s.supply) * 100;
      });
      return { s, values };
    });
    const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatPct(Math.abs(v), locale, 3)}`;
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase(
        series.map((s) => s.symbol),
        {},
      ),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        return tooltipHtml(
          f.tooltipDate(dates[i]),
          lines.filter((l) => l.values[i] != null).map((l) => ({ name: l.s.symbol, color: l.s.color, value: pct(l.values[i] as number), line: true })),
        );
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v)),
      yAxis: valueYAxis((v) => pct(v)),
      series: lines.map((l) => ({
        type: "line" as const,
        name: l.s.symbol,
        data: l.values,
        symbol: "none",
        smooth: 0.2,
        connectNulls: true,
        lineStyle: { width: 2.4, color: l.s.color },
        itemStyle: { color: l.s.color },
      })),
    } satisfies ChartOption;
  }, [series, range, f, locale]);

  return (
    <Panel
      id="compare-cumulative"
      title={t("chartTitle")}
      subtitle={t("chartSubtitle")}
      actions={<RangeTabs options={CHART_RANGES} value={range} onChange={setRange} chartLabel={t("chartTitle")} />}
    >
      {option ? <EChart option={option} className="h-[320px] sm:h-[400px]" ariaLabel={t("chartTitle")} /> : null}
      <p className="mt-3 text-[12px] leading-relaxed text-muted">{t("chartNote")}</p>
    </Panel>
  );
}
