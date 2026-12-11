"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { Grouped, TvlVolumeSet } from "@/lib/series";
import { Panel } from "../ui/Panel";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { GROUPED_RANGES, from, pickGrouped, type RangeKey } from "./ranges";
import { RangeTabs } from "./RangeTabs";
import {
  C,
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

const HEIGHT = "h-[300px] sm:h-[340px]";

export function TvlVolumeChart({ data }: { data: Grouped<TvlVolumeSet> }) {
  const t = useTranslations("charts");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("1y");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const title = t("tvlVolume.title");
  const tvlName = t("tvlVolume.tvl");
  const volumeName = t("tvlVolume.volume");
  const { set, granularity, start } = pickGrouped(data, range);

  const option = useMemo<ChartOption | null>(() => {
    const dates = from(set.dates, start);
    if (dates.length === 0) return null;
    const tvl = from(set.tvl, start);
    const volume = from(set.volume, start);
    const lastIdx = dates.length - 1;
    const isOn = (n: string) => selected[n] !== false;
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase([tvlName, volumeName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        if (isOn(tvlName)) rows.push({ name: tvlName, color: C.metricA, value: tvl[i] === null ? "—" : f.usd(tvl[i] as number), line: true });
        if (isOn(volumeName)) rows.push({ name: volumeName, color: C.volume, value: volume[i] === null ? "—" : f.usd(volume[i] as number) });
        return tooltipHtml(f.tooltipDate(dates[i], granularity, set.partialLast && i === lastIdx), rows);
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v, granularity)),
      yAxis: [valueYAxis((v) => f.axisUsd(v)), valueYAxis((v) => f.axisUsd(v), { position: "right", showSplit: false })],
      series: [
        {
          type: "bar",
          name: volumeName,
          yAxisIndex: 1,
          data: volume.map((v, i) =>
            // The last week/month is still in progress: draw it fainter.
            set.partialLast && i === lastIdx ? { value: v, itemStyle: { opacity: 0.45 } } : v,
          ),
          barMaxWidth: 18,
          itemStyle: { color: C.bars, borderRadius: [2, 2, 0, 0] },
          emphasis: { itemStyle: { color: C.barsHover } },
          z: 1,
        },
        {
          type: "line",
          name: tvlName,
          yAxisIndex: 0,
          data: tvl,
          symbol: "none",
          smooth: 0.15,
          lineStyle: { width: 1.8, color: C.metricA },
          itemStyle: { color: C.metricA },
          areaStyle: { color: verticalFade(C.metricA, 0.16, 0) },
          z: 2,
        },
      ],
    } satisfies ChartOption;
  }, [set, start, granularity, selected, f, tvlName, volumeName]);

  return (
    <Panel
      id="tvl-volume"
      title={title}
      subtitle={f.granularityLabel(granularity)}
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
