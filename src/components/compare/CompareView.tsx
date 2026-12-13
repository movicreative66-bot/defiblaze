"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import { formatPct } from "@/lib/format";
import type { SupplyWindow } from "@/lib/series";
import type { CompareRow, CompareSeries } from "@/lib/supply-compare";
import { EChart } from "../charts/EChart";
import type { ChartOption } from "../charts/echarts-setup";
import type { RangeKey } from "../charts/ranges";
import { RangeTabs } from "../charts/RangeTabs";
import { baseOption, categoryXAxis, gridBase, legendBase, tooltipBase, tooltipHtml, tooltipIndex, valueYAxis } from "../charts/theme";
import { useChartFormat } from "../charts/useChartFormat";
import { Panel } from "../ui/Panel";
import { CompareBars } from "./CompareBars";

type WindowKey = SupplyWindow["key"];
const WINDOWS: WindowKey[] = ["7d", "30d", "90d", "1y"];
const CHART_RANGES: RangeKey[] = ["30d", "90d", "1y"];
const CHART_DAYS: Record<string, number> = { "30d": 30, "90d": 90, "1y": 365 };

/** The comparison bars with a window selector. */
export function CompareWindows({ rowsByWindow }: { rowsByWindow: Record<WindowKey, CompareRow[]> }) {
  const t = useTranslations("comparePage");
  const [w, setW] = useState<WindowKey>("30d");
  return (
    <Panel
      id="compare-bars"
      title={t("barsTitle")}
      subtitle={t("barsSubtitle")}
      actions={<RangeTabs options={WINDOWS} value={w} onChange={(r) => setW(r as WindowKey)} chartLabel={t("barsTitle")} />}
      blaze
    >
      <CompareBars rows={rowsByWindow[w]} large />
    </Panel>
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
