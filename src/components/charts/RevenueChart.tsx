"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { RevenueData, RevenueTotals } from "@/lib/series";
import { Panel } from "../ui/Panel";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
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
import { RangeTabs } from "./RangeTabs";
import type { RangeKey } from "./ranges";
import { useChartFormat } from "./useChartFormat";

const HEIGHT = "h-[240px] sm:h-[260px]";
const RANGES: RangeKey[] = ["1y", "all"];

/** Fees users paid vs revenue the protocol kept (DefiLlama), monthly, with period totals. */
export function RevenueChart({ data, note }: { data: RevenueData; note?: string }) {
  const t = useTranslations("charts.revenue");
  const tc = useTranslations("charts");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("1y");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const title = t("title");
  const feesName = t("fees");
  const revenueName = t("revenue");

  const option = useMemo<ChartOption | null>(() => {
    const n = range === "1y" ? 12 : null;
    const start = n === null ? 0 : Math.max(0, data.monthly.dates.length - n);
    const dates = data.monthly.dates.slice(start);
    if (dates.length === 0) return null;
    const fees = data.monthly.fees.slice(start);
    const revenue = data.monthly.revenue.slice(start);
    const lastIdx = dates.length - 1;
    const isOn = (k: string) => selected[k] !== false;
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase([feesName, revenueName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        if (isOn(feesName)) rows.push({ name: feesName, color: withAlpha(C.metricA, 0.7), value: fees[i] === null ? "—" : f.usd(fees[i] as number) });
        if (isOn(revenueName)) rows.push({ name: revenueName, color: C.metricB, value: revenue[i] === null ? "—" : f.usd(revenue[i] as number) });
        return tooltipHtml(f.tooltipDate(dates[i], "month", data.monthly.partialLast && i === lastIdx), rows);
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v, "month")),
      yAxis: valueYAxis((v) => f.axisUsd(v)),
      series: [
        {
          type: "bar",
          name: feesName,
          data: fees,
          barMaxWidth: 18,
          barGap: "-100%",
          itemStyle: { color: withAlpha(C.metricA, 0.28), borderRadius: [2, 2, 0, 0] },
          emphasis: { itemStyle: { color: withAlpha(C.metricA, 0.45) } },
          z: 1,
        },
        {
          type: "bar",
          name: revenueName,
          data: revenue,
          barMaxWidth: 18,
          itemStyle: { color: C.metricB, borderRadius: [2, 2, 0, 0] },
          z: 2,
        },
      ],
    } satisfies ChartOption;
  }, [data, range, selected, f, feesName, revenueName]);

  const tile = (label: string, v: RevenueTotals, extra?: string) => (
    <div className="rounded-xl border border-border bg-bg/40 px-4 py-3">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="num mt-0.5 text-xl font-semibold text-text">{v.revenue === null ? "—" : f.usd(v.revenue)}</div>
      <div className="text-xs text-muted">
        {t("feesLine", { value: v.fees === null ? "—" : f.usd(v.fees) })}
        {extra ? ` · ${extra}` : ""}
      </div>
    </div>
  );

  return (
    <Panel
      id="revenue"
      title={title}
      subtitle={t("subtitle")}
      actions={<RangeTabs options={RANGES} value={range} onChange={setRange} chartLabel={title} />}
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {tile(t("last30d"), data.last30d, data.last30d.revenue !== null ? t("perYear", { value: f.usd((data.last30d.revenue / Math.max(1, data.last30d.days)) * 365) }) : undefined)}
        {tile(t("last365d"), data.last365d)}
        {tile(t("allTime", { date: data.allTime.since ? f.tooltipDate(data.allTime.since, "month") : "—" }), data.allTime)}
      </div>
      {option ? (
        <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
      ) : (
        <ChartEmpty message={tc("noData")} className={HEIGHT} />
      )}
      {note ? <p className="mt-3 text-[12px] leading-relaxed text-muted">{note}</p> : null}
    </Panel>
  );
}
