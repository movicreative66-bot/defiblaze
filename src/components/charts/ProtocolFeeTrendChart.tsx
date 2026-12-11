"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { ProtocolFeeTrendData } from "@/lib/series";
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

const HEIGHT = "h-[260px] sm:h-[280px]";

export function ProtocolFeeTrendChart({ data, symbol }: { data: ProtocolFeeTrendData; symbol: string }) {
  const t = useTranslations("charts");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("90d");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const title = t("protocolFeeTrend.title");
  const feesName = t("protocolFeeTrend.fees");
  const maName = t("protocolFeeTrend.ma7");

  const option = useMemo<ChartOption | null>(() => {
    // Daily bars for every range: protocol fees only exist since the fee switch.
    const start = dailyStart(data.dates.length, range);
    const dates = from(data.dates, start);
    if (dates.length === 0) return null;
    const fees = from(data.fees, start);
    const ma7 = from(data.ma7, start);
    const isOn = (n: string) => selected[n] !== false;
    return {
      ...baseOption(),
      grid: gridBase(),
      legend: legendBase([feesName, maName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        if (isOn(feesName)) rows.push({ name: feesName, color: C.metricB, value: fees[i] === null ? "—" : f.usd(fees[i] as number) });
        if (isOn(maName)) rows.push({ name: maName, color: C.text, value: ma7[i] === null ? "—" : f.usd(ma7[i] as number), line: true });
        return tooltipHtml(f.tooltipDate(dates[i]), rows);
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v)),
      yAxis: valueYAxis((v) => f.axisUsd(v)),
      series: [
        {
          type: "bar",
          name: feesName,
          data: fees,
          barMaxWidth: 14,
          itemStyle: { color: withAlpha(C.coverage, 0.5), borderRadius: [2, 2, 0, 0] },
          emphasis: { itemStyle: { color: C.metricB } },
        },
        {
          type: "line",
          name: maName,
          data: ma7,
          symbol: "none",
          smooth: 0.25,
          lineStyle: { width: 1.8, color: C.text },
          itemStyle: { color: C.text },
        },
      ],
    } satisfies ChartOption;
  }, [data, range, selected, f, feesName, maName]);

  return (
    <Panel
      id="protocol-fee-trend"
      title={title}
      subtitle={t("protocolFeeTrend.note", { symbol })}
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
