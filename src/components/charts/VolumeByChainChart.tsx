"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { OTHERS_ID } from "@/lib/chains";
import type { Grouped, VolumeByChainSet } from "@/lib/series";
import { Panel } from "../ui/Panel";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { GROUPED_RANGES, from, pickGrouped, type RangeKey } from "./ranges";
import { RangeTabs } from "./RangeTabs";
import {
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

const HEIGHT = "h-[320px] sm:h-[360px]";

export function VolumeByChainChart({ data }: { data: Grouped<VolumeByChainSet> }) {
  const t = useTranslations("charts");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("90d");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const title = t("volumeByChain.title");
  const othersName = t("volumeByChain.others");
  const { set, granularity, start } = pickGrouped(data, range);

  const option = useMemo<ChartOption | null>(() => {
    const dates = from(set.dates, start);
    if (dates.length === 0) return null;
    const lastIdx = dates.length - 1;
    const series = set.series.map((s) => ({
      ...s,
      name: s.id === OTHERS_ID ? othersName : s.name,
      values: from(s.values, start),
    }));
    const isOn = (n: string) => selected[n] !== false;
    const visible = series.filter((s) => isOn(s.name));
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase(
        series.map((s) => s.name),
        selected,
      ),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [...visible].reverse().map((s) => ({
          name: s.name,
          color: s.color,
          value: s.values[i] === null ? "—" : f.usd(s.values[i] as number),
        }));
        const total = visible.reduce((acc, s) => acc + (s.values[i] ?? 0), 0);
        return tooltipHtml(
          f.tooltipDate(dates[i], granularity, set.partialLast && i === lastIdx),
          rows,
          { label: t("total"), value: f.usd(total) },
        );
      }),
      xAxis: { ...categoryXAxis(dates, (v) => f.axisDate(v, granularity)), boundaryGap: false },
      yAxis: valueYAxis((v) => f.axisUsd(v)),
      series: series.map((s) => ({
        type: "line" as const,
        name: s.name,
        stack: "volume",
        data: s.values,
        symbol: "none",
        smooth: 0.2,
        lineStyle: { width: 0 },
        areaStyle: { color: s.color, opacity: 0.85 },
        itemStyle: { color: s.color },
        emphasis: { focus: "series" as const },
      })),
    } satisfies ChartOption;
  }, [set, start, granularity, selected, f, othersName, t]);

  return (
    <Panel
      id="volume-by-chain"
      title={title}
      subtitle={`${t("volumeByChain.subtitle")} · ${f.granularityLabel(granularity)}`}
      actions={<RangeTabs options={GROUPED_RANGES} value={range} onChange={setRange} chartLabel={title} />}
    >
      {option ? (
        <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
      ) : (
        <ChartEmpty message={t("noData")} className={HEIGHT} />
      )}
    </Panel>
  );
}
