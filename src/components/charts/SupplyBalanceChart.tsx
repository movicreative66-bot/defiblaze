"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { formatCompact, formatPct } from "@/lib/format";
import type { SupplyBalanceData, SupplyWindow } from "@/lib/series";
import { Panel } from "../ui/Panel";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { GROUPED_RANGES, dailyStart, from, type RangeKey } from "./ranges";
import { RangeTabs } from "./RangeTabs";
import {
  C,
  withAlpha,
  baseOption,
  categoryXAxis,
  gridBase,
  legendBase,
  tooltipBase,
  tooltipHtml,
  tooltipIndex,
  valueYAxis,
  type TooltipRow,
} from "./theme";
import { useChartFormat } from "./useChartFormat";

const HEIGHT = "h-[280px] sm:h-[320px]";
const HEIGHT_FEATURED = "h-[300px] sm:h-[380px]";

/**
 * Issuance (up) against burn (down) per day, the net change, and averages over several windows.
 * `featured`: the page's main box (SOL, ETH, CAKE): a verdict with the yearly %, a meter of how much
 * of the issuance the burn covers, the cumulative supply change and the token comparison (children).
 */
export function SupplyBalanceChart({
  data,
  windows,
  symbol,
  subtitle,
  note,
  labels = {},
  featured = false,
  pending,
  children,
}: {
  data: SupplyBalanceData;
  windows: SupplyWindow[];
  symbol: string;
  /** Per-token texts; `{symbol}` in the subtitle is replaced. */
  subtitle?: string;
  note?: string;
  /** Per-token names (e.g. "released" instead of "issuance"); `split` takes {issued} and {burned}. */
  labels?: Partial<Record<"title" | "issuance" | "burn" | "inflationary" | "deflationary" | "split", string>>;
  featured?: boolean;
  /** Featured box with no measured days yet: shown instead of the verdict and the charts. */
  pending?: ReactNode;
  /** Shown under the charts (the comparison between tokens). */
  children?: ReactNode;
}) {
  const t = useTranslations("supplyBalance");
  const locale = useLocale();
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("90d");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const issName = labels.issuance ?? t("issuance");
  const burnName = labels.burn ?? t("burn");
  const title = labels.title ?? t("title");
  const netName = t("net");

  const option = useMemo<ChartOption | null>(() => {
    const start = dailyStart(data.dates.length, range);
    const dates = from(data.dates, start);
    if (dates.length === 0) return null;
    const iss = from(data.issuance, start);
    const burn = from(data.burn, start);
    const net = from(data.net, start);
    const est = from(data.estimated, start);
    const isOn = (n: string) => selected[n] !== false;
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase([issName, burnName, netName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        if (isOn(issName)) rows.push({ name: issName, color: C.contrast, value: `+${f.axis(iss[i])} ${symbol}` });
        if (isOn(burnName))
          rows.push({ name: est[i] ? `${burnName} (${t("estimatedShort")})` : burnName, color: C.blaze2, value: `−${f.axis(burn[i])} ${symbol}` });
        if (isOn(netName)) rows.push({ name: netName, color: C.text, value: `${net[i] >= 0 ? "+" : "−"}${f.axis(Math.abs(net[i]))} ${symbol}`, line: true });
        return tooltipHtml(f.tooltipDate(dates[i]), rows);
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v)),
      yAxis: valueYAxis((v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${f.axis(Math.abs(v))}`),
      series: [
        {
          type: "bar",
          name: issName,
          stack: "flow",
          data: iss,
          barMaxWidth: 12,
          itemStyle: { color: withAlpha(C.contrast, 0.75), borderRadius: [2, 2, 0, 0] },
        },
        {
          type: "bar",
          name: burnName,
          stack: "flow",
          data: burn.map((v, i) => ({ value: -v, itemStyle: { color: est[i] ? withAlpha(C.blaze2, 0.45) : C.blaze2 } })),
          barMaxWidth: 12,
          itemStyle: { color: C.blaze2, borderRadius: [0, 0, 2, 2] },
        },
        {
          type: "line",
          name: netName,
          data: net,
          symbol: "none",
          smooth: 0.25,
          lineStyle: { width: 1.8, color: C.text },
          itemStyle: { color: C.text },
        },
      ],
    } satisfies ChartOption;
  }, [data, range, selected, f, issName, burnName, netName, symbol, t]);

  // Cumulative change of the supply over the selected range (featured box only).
  const cumulative = useMemo<ChartOption | null>(() => {
    if (!featured) return null;
    const start = dailyStart(data.dates.length, range);
    const dates = from(data.dates, start);
    if (dates.length === 0) return null;
    const sums: number[] = [];
    for (const v of from(data.net, start)) sums.push((sums.at(-1) ?? 0) + v);
    // Batch tokens: only the days a weekly burn closed the week (the rest is mid-week noise).
    const settled = data.settled ? from(data.settled, start) : null;
    // Start at 0 on the first closed week, so a range that opens mid-week does not shift the line.
    const base = settled ? (sums[settled.indexOf(true)] ?? 0) : 0;
    const values: (number | null)[] = settled ? sums.map((v, i) => (settled[i] ? v - base : null)) : sums;
    const lastValue = [...values].reverse().find((v) => v != null) ?? 0;
    const up = lastValue >= 0;
    const color = up ? C.contrast : C.blaze2;
    return {
      ...baseOption(),
      grid: gridBase(),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const v = values[i];
        if (v == null) return "";
        return tooltipHtml(f.tooltipDate(dates[i]), [{ name: t("cumulative"), color, value: `${v >= 0 ? "+" : "−"}${f.axis(Math.abs(v))} ${symbol}`, line: true }]);
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v)),
      yAxis: valueYAxis((v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${f.axis(Math.abs(v))}`),
      series: [
        {
          type: "line",
          name: t("cumulative"),
          data: values,
          symbol: "none",
          smooth: 0.2,
          connectNulls: true,
          lineStyle: { width: 2.2, color },
          itemStyle: { color },
          areaStyle: { color: withAlpha(color, 0.18) },
        },
      ],
    } satisfies ChartOption;
  }, [featured, data, range, f, symbol, t]);

  const fmt = (v: number) => formatCompact(Math.abs(v), locale);
  const head = windows.find((w) => w.key === "30d") ?? windows[0] ?? null;
  const coverage = head && head.issuance > 0 ? (head.burn / head.issuance) * 100 : null;
  const headUp = head ? head.net > 0 : false;
  const signedPct = (v: number) => `${v >= 0 ? "+" : "−"}${formatPct(Math.abs(v), locale, 2)}`;

  return (
    <Panel
      id="supply-balance"
      title={title}
      subtitle={subtitle ? subtitle.replace("{symbol}", symbol) : t("subtitle", { symbol })}
      actions={<RangeTabs options={GROUPED_RANGES} value={range} onChange={setRange} chartLabel={title} />}
      blaze={featured}
    >
      {featured && pending && data.dates.length === 0 ? pending : null}
      {featured && head ? (
        <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
            <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{t(`window.${head.key}`, { days: head.days })}</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span
                className="rounded-full px-3 py-1 text-[13px] font-semibold"
                style={
                  headUp
                    ? { color: "var(--chart-contrast)", background: "color-mix(in srgb, var(--chart-contrast) 15%, transparent)" }
                    : { color: "var(--color-blaze-3)", background: "color-mix(in srgb, var(--color-blaze-2) 18%, transparent)" }
                }
              >
                {headUp ? (labels.inflationary ?? t("inflationary")) : (labels.deflationary ?? t("deflationary"))}
              </span>
              <span className="text-[13px] text-muted">{t(headUp ? "verdictUp" : "verdictDown", { symbol })}</span>
            </p>
            <p className="mt-3 text-[40px] font-semibold leading-none tracking-tight tabular-nums text-text sm:text-[52px]">
              {head.annualPct !== null ? signedPct(head.annualPct) : "—"}
              <span className="ml-2 text-[14px] font-medium tracking-normal text-muted">{t("perYearShort")}</span>
            </p>
            <p className="mt-2 text-[13px] tabular-nums text-muted">
              {head.net >= 0 ? "+" : "−"}
              {fmt(head.net)} {t("perDay", { symbol })}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[12px] text-muted">{t("issuedPerDay")}</p>
                <p className="mt-1 text-[22px] font-semibold tabular-nums" style={{ color: "var(--chart-contrast)" }}>
                  +{fmt(head.issuance)} <span className="text-[12px] font-medium text-muted">{symbol}</span>
                </p>
              </div>
              <div>
                <p className="text-[12px] text-muted">{t("burnedPerDay")}</p>
                <p className="mt-1 text-[22px] font-semibold tabular-nums text-blaze-3">
                  −{fmt(head.burn)} <span className="text-[12px] font-medium text-muted">{symbol}</span>
                </p>
              </div>
            </div>
            {coverage !== null ? (
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-2 text-[12px] text-muted">
                  <span>{t("coverageLabel")}</span>
                  <span className="text-[15px] font-semibold tabular-nums text-text">{formatPct(coverage, locale, coverage < 10 ? 2 : 1)}</span>
                </div>
                {/* 0–200%: the mark in the middle is where burn equals issuance. */}
                <div className="relative mt-2 h-3 rounded-full" style={{ background: "var(--gauge-track)" }}>
                  <div
                    className="h-3 rounded-full"
                    style={{ width: `${Math.max(1.5, Math.min(100, coverage / 2))}%`, background: "var(--blaze-gradient)" }}
                  />
                  <span className="absolute inset-y-[-4px] left-1/2 w-0.5 rounded bg-text/70" aria-hidden="true" />
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-muted/80">
                  <span>0%</span>
                  <span>{t("balancePoint")}</span>
                  <span>200%</span>
                </div>
                <p className="mt-2 text-[12px] text-muted">{t("per100", { symbol, burned: coverage.toLocaleString(locale, { maximumFractionDigits: coverage < 10 ? 2 : 1 }) })}</p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {windows.map((w) => {
          const inflationary = w.net > 0;
          return (
            <div key={w.key} className="rounded-xl border border-border bg-surface-2/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-muted">{t(`window.${w.key}`, { days: w.days })}</span>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={
                    inflationary
                      ? { color: "var(--chart-contrast)", background: "color-mix(in srgb, var(--chart-contrast) 15%, transparent)" }
                      : { color: "var(--color-blaze-3)", background: "color-mix(in srgb, var(--color-blaze-2) 18%, transparent)" }
                  }
                >
                  {inflationary ? (labels.inflationary ?? t("inflationary")) : (labels.deflationary ?? t("deflationary"))}
                </span>
              </div>
              <p className="mt-2 text-[20px] font-semibold tabular-nums text-text">
                {w.net >= 0 ? "+" : "−"}
                {fmt(w.net)} <span className="text-[12px] font-medium text-muted">{t("perDay", { symbol })}</span>
              </p>
              <p className="mt-1 text-[12px] text-muted tabular-nums">
                {w.annualPct !== null ? t("annual", { pct: `${w.annualPct >= 0 ? "+" : "−"}${formatPct(Math.abs(w.annualPct), locale, 2)}` }) : null}
              </p>
              <p className="mt-1 text-[11px] text-muted/80 tabular-nums">
                {labels.split ? labels.split.replace("{issued}", fmt(w.issuance)).replace("{burned}", fmt(w.burn)) : t("split", { issued: fmt(w.issuance), burned: fmt(w.burn) })}
                {w.estimated ? ` · ${t("includesEstimate")}` : ""}
              </p>
            </div>
          );
        })}
      </div>
      {featured && pending && data.dates.length === 0 ? null : featured ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <p className="mb-1 text-[12px] font-medium text-muted">{t("dailyTitle")}</p>
            {option ? (
              <EChart option={option} className={HEIGHT_FEATURED} ariaLabel={title} onLegendChange={setSelected} />
            ) : (
              <ChartEmpty message={t("noData")} className={HEIGHT_FEATURED} />
            )}
          </div>
          <div>
            <p className="mb-1 text-[12px] font-medium text-muted">{t("cumulativeTitle", { symbol })}</p>
            {cumulative ? (
              <EChart option={cumulative} className={HEIGHT_FEATURED} ariaLabel={t("cumulativeTitle", { symbol })} />
            ) : (
              <ChartEmpty message={t("noData")} className={HEIGHT_FEATURED} />
            )}
          </div>
        </div>
      ) : option ? (
        <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
      ) : (
        <ChartEmpty message={t("noData")} className={HEIGHT} />
      )}
      <p className="mt-3 text-[12px] leading-relaxed text-muted">{note ?? t("note")}</p>
      {children}
    </Panel>
  );
}
