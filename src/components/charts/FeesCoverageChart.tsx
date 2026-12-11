"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { Change } from "@/lib/schemas";
import type { FeesSet, Grouped } from "@/lib/series";
import { ChangeBadge } from "../ui/ChangeBadge";
import { Panel } from "../ui/Panel";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { GROUPED_RANGES, from, pickGrouped, type RangeKey } from "./ranges";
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
  verticalFade,
  type TooltipRow,
} from "./theme";
import { useChartFormat } from "./useChartFormat";

const HEIGHT = "h-[260px] sm:h-[280px]";

export function FeesCoverageChart({
  data,
  coverage30d,
}: {
  data: Grouped<FeesSet>;
  coverage30d: { value: number | null; change: Change };
}) {
  const t = useTranslations("charts");
  const tch = useTranslations("change");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("90d");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const title = t("fees.title");
  const swapName = t("fees.swapFees");
  const protocolName = t("fees.protocolFees");
  const coverageName = t("fees.coverage");
  const { set, granularity, start } = pickGrouped(data, range);

  const option = useMemo<ChartOption | null>(() => {
    const dates = from(set.dates, start);
    if (dates.length === 0) return null;
    const swap = from(set.swapFees, start);
    const protocol = from(set.protocolFees, start);
    const coverage = from(set.coverage, start).map((v) => (v === null ? null : v * 100));
    const lastIdx = dates.length - 1;
    const isOn = (n: string) => selected[n] !== false;
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase([swapName, protocolName, coverageName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        if (isOn(swapName)) rows.push({ name: swapName, color: C.metricA, value: swap[i] === null ? "—" : f.usd(swap[i] as number), line: true });
        if (isOn(protocolName)) rows.push({ name: protocolName, color: C.metricB, value: protocol[i] === null ? "—" : f.usd(protocol[i] as number), line: true });
        if (isOn(coverageName)) rows.push({ name: coverageName, color: withAlpha(C.coverage, 0.45), value: coverage[i] === null ? "—" : f.pct(coverage[i] as number, 2) });
        return tooltipHtml(f.tooltipDate(dates[i], granularity, set.partialLast && i === lastIdx), rows);
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v, granularity)),
      yAxis: [valueYAxis((v) => f.axisUsd(v)), valueYAxis((v) => f.pct(v, 0), { position: "right", showSplit: false })],
      series: [
        {
          type: "bar",
          name: coverageName,
          yAxisIndex: 1,
          data: coverage,
          barMaxWidth: 16,
          itemStyle: { color: withAlpha(C.coverage, 0.13), borderRadius: [2, 2, 0, 0] },
          emphasis: { itemStyle: { color: withAlpha(C.coverage, 0.26) } },
          z: 1,
        },
        {
          type: "line",
          name: swapName,
          data: swap,
          symbol: "none",
          smooth: 0.15,
          lineStyle: { width: 1.6, color: C.metricA },
          itemStyle: { color: C.metricA },
          z: 2,
        },
        {
          type: "line",
          name: protocolName,
          data: protocol,
          symbol: "none",
          smooth: 0.15,
          lineStyle: { width: 2, color: C.metricB },
          itemStyle: { color: C.metricB },
          // Protocol fees are a small fraction of swap fees; the fill keeps the band readable.
          areaStyle: { color: verticalFade(C.metricB, 0.35, 0.05) },
          z: 3,
        },
      ],
    } satisfies ChartOption;
  }, [set, start, granularity, selected, f, swapName, protocolName, coverageName]);

  return (
    <Panel
      id="fees-coverage"
      title={title}
      subtitle={f.granularityLabel(granularity)}
      actions={<RangeTabs options={GROUPED_RANGES} value={range} onChange={setRange} chartLabel={title} />}
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-bg/40 px-4 py-3">
        <div>
          <div className="text-[13px] text-muted">{t("fees.coverage30d")}</div>
          <div className="num mt-0.5 text-2xl font-semibold text-text">
            {coverage30d.value === null ? "—" : f.pct(coverage30d.value * 100, 2)}
          </div>
          <div className="text-xs text-muted">{t("fees.coverageHint")}</div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <ChangeBadge change={coverage30d.change} locale={f.locale} />
          <span className="text-muted">{tch(coverage30d.change.period)}</span>
        </div>
      </div>
      {option ? (
        <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
      ) : (
        <ChartEmpty message={t("noData")} className={HEIGHT} />
      )}
    </Panel>
  );
}
