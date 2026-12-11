"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { BurnHistoryData } from "@/lib/series";
import { Panel } from "../ui/Panel";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { BURN_RANGES, dailyStart, from, type RangeKey } from "./ranges";
import { RangeTabs } from "./RangeTabs";
import {
  blazeLine,
  optionalColor,
  C,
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

const HEIGHT = "h-[320px] sm:h-[380px]";

export function BurnHistoryChart({
  data,
  symbol,
  mechanism,
  subtitle,
  title: titleOverride,
}: {
  data: BurnHistoryData;
  symbol: string;
  mechanism: string;
  /** Overrides the default subtitle (which assumes a multi-chain programmatic burn). */
  subtitle?: string;
  /** Overrides the title (tokens that are not burned). */
  title?: string;
}) {
  const t = useTranslations("charts");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("90d");
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const title = titleOverride ?? t("burnHistory.title");
  const totalName = t("total");
  const priceName = t("burnHistory.price", { symbol });

  const option = useMemo<ChartOption | null>(() => {
    if (data.dates.length === 0) return null;
    const start = dailyStart(data.dates.length, range);
    const dates = from(data.dates, start);
    const isOn = (name: string) => selected[name] !== false;
    const chains = data.chains.map((c) => ({ ...c, values: from(c.values, start) }));
    const visible = chains.filter((c) => isOn(c.name));
    // The total follows the legend: hiding a chain removes it from the total.
    const total = dates.map((_, i) => {
      let sum: number | null = null;
      for (const c of visible) {
        const v = c.values[i];
        if (v !== null) sum = (sum ?? 0) + v;
      }
      return sum;
    });
    const price = from(data.price, start);
    const last = dates[dates.length - 1];
    const milestones = data.milestones.filter((m) => m.date >= dates[0] && m.date <= last);
    const dense = dates.length > 120;

    // Themes whose bars share the blaze hue set their own color for the total line.
    const totalColor = optionalColor("--chart-total");
    return {
      ...baseOption(),
      // Extra top room for the milestone labels.
      grid: { ...gridBase(), top: milestones.length ? 30 : 16 },
      legend: legendBase([...chains.map((c) => c.name), totalName, priceName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [...visible].reverse().map((c) => ({
          name: c.name,
          color: c.color,
          value: c.values[i] === null ? "—" : `${f.compact(c.values[i] as number)} ${symbol}`,
        }));
        if (isOn(priceName) && price[i] !== null) {
          rows.push({ name: priceName, color: C.price, value: f.usd(price[i] as number), line: true });
        }
        return tooltipHtml(
          f.tooltipDate(dates[i]),
          rows,
          { label: totalName, value: total[i] === null ? "—" : `${f.compact(total[i] as number)} ${symbol}` },
        );
      }),
      xAxis: categoryXAxis(dates, (v) => f.axisDate(v)),
      yAxis: [
        valueYAxis((v) => f.axis(v)),
        valueYAxis((v) => f.axisUsd(v), { position: "right", showSplit: false }),
      ],
      series: [
        ...chains.map((c) => ({
          type: "bar" as const,
          name: c.name,
          stack: "burn",
          data: c.values,
          barMaxWidth: 22,
          itemStyle: { color: c.color, borderColor: C.surface, borderWidth: dense ? 0 : 0.6 },
          emphasis: { focus: "series" as const },
        })),
        {
          type: "line" as const,
          name: totalName,
          data: total,
          symbol: "none",
          z: 5,
          // Thinner when there are many bars, so the dashes do not swamp them.
          lineStyle: { type: "dashed" as const, width: dense ? 1.1 : 1.6, opacity: dense ? 0.85 : 1, color: totalColor ?? blazeLine() },
          itemStyle: { color: totalColor ?? C.blaze2 },
        },
        {
          type: "line" as const,
          name: priceName,
          yAxisIndex: 1,
          data: price,
          symbol: "none",
          smooth: 0.2,
          z: 4,
          lineStyle: { width: 1.25, color: C.price, opacity: 0.85 },
          itemStyle: { color: C.price },
        },
        {
          // Invisible carrier for milestone lines, so they stay when a legend item is hidden.
          type: "line" as const,
          name: "__milestones",
          data: dates.map(() => null),
          silent: true,
          tooltip: { show: false },
          markLine: {
            symbol: "none",
            silent: true,
            animation: false,
            lineStyle: { color: "rgba(255,255,255,0.32)", type: [4, 4], width: 1 },
            label: {
              show: true,
              position: "end",
              distance: 6,
              // Text starts at the line and runs right, so a milestone on the first day is not clipped.
              align: "left",
              color: C.muted,
              fontSize: 11,
              formatter: (p: { name?: string }) => p.name ?? "",
            },
            data: milestones.map((m) => ({ name: m.label, xAxis: m.date })),
          },
        },
      ],
    } satisfies ChartOption;
  }, [data, range, selected, f, symbol, totalName, priceName]);

  return (
    <Panel
      id="burn-history"
      title={title}
      subtitle={subtitle ?? t("burnHistory.subtitle", { symbol })}
      actions={<RangeTabs options={BURN_RANGES} value={range} onChange={setRange} chartLabel={title} />}
    >
      {option ? (
        <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
      ) : (
        <ChartEmpty message={t("noData")} className={HEIGHT} />
      )}
      <p className="mt-4 max-w-3xl text-[13px] leading-relaxed text-muted">{mechanism}</p>
    </Panel>
  );
}
