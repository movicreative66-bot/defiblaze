"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { Change } from "@/lib/schemas";
import type { ProjectionData } from "@/lib/series";
import { ChangeBadge } from "../ui/ChangeBadge";
import { Panel } from "../ui/Panel";
import { TokenBadge } from "../ui/TokenBadge";
import { EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import {
  blazeLine,
  C,
  baseOption,
  chartFonts,
  tooltipBase,
  tooltipHtml,
  tooltipIndex,
  valueYAxis,
  verticalFade,
  type TooltipRow,
} from "./theme";
import { useChartFormat } from "./useChartFormat";

export function ProjectionChart({
  data,
  projection,
  symbol,
  logo,
  note = null,
}: {
  /** What is projected when it is not the burn: JUP's buybacks, CAKE's net burn. */
  note?: "buyback" | "net" | null;
  data: ProjectionData;
  projection: { amount: number; usd: number | null; pctOfCirculating: number | null; change: Change; windowDays: number };
  symbol: string;
  logo?: string;
}) {
  const t = useTranslations("charts");
  const tc = useTranslations("cards");
  const tch = useTranslations("change");
  const f = useChartFormat();
  const title = t("projection.title");
  const ytdName = t("projection.ytd", { year: data.year });
  const projectedName = t("projection.projected");

  const option = useMemo<ChartOption>(
    () => ({
      ...baseOption(),
      grid: { left: 4, right: 4, top: 12, bottom: 4 },
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        if (data.cumulative[i] !== null)
          rows.push({ name: ytdName, color: C.blaze2, value: `${f.compact(data.cumulative[i] as number)} ${symbol}`, line: true });
        if (data.projected[i] !== null && data.dates[i] > data.lastDay)
          rows.push({ name: projectedName, color: C.contrast, value: `${f.compact(data.projected[i] as number)} ${symbol}`, line: true });
        return tooltipHtml(f.tooltipDate(data.dates[i]), rows);
      }),
      xAxis: {
        type: "category",
        data: data.dates,
        boundaryGap: false,
        axisLine: { lineStyle: { color: C.axis } },
        axisTick: { show: false },
        axisPointer: { type: "line", lineStyle: { color: "rgba(255,255,255,0.15)" } },
        axisLabel: {
          color: C.muted,
          fontSize: 11,
          fontFamily: chartFonts().mono,
          hideOverlap: true,
          // One label per month, on its first day.
          interval: (_index: number, value: string) => value.endsWith("-01"),
          formatter: (v: string) => f.monthShort(v),
        },
      },
      yAxis: valueYAxis((v) => f.axis(v)),
      series: [
        {
          type: "line",
          name: ytdName,
          data: data.cumulative,
          symbol: "none",
          lineStyle: { width: 2, color: blazeLine() },
          areaStyle: { color: verticalFade(C.blaze2, 0.2, 0) },
          itemStyle: { color: C.blaze2 },
        },
        {
          type: "line",
          name: projectedName,
          data: data.projected,
          symbol: "none",
          lineStyle: { width: 1.6, type: "dashed", color: C.contrast },
          itemStyle: { color: C.contrast },
        },
      ],
    }),
    [data, f, symbol, ytdName, projectedName],
  );

  return (
    <Panel id="projection" title={title} blaze>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
        <div>
          <div className="num text-3xl font-bold text-text sm:text-4xl">
            {f.compact(projection.amount)}{" "}
            <span className="inline-flex items-center gap-1.5 align-middle text-lg text-muted">
              {logo ? <TokenBadge symbol={symbol} color="" logo={logo} size={20} /> : null}
              {symbol}
            </span>
          </div>
          <div className="num mt-1 text-sm text-muted">
            {projection.usd !== null ? tc("approxUsdNow", { value: f.usd(projection.usd) }) : null}
            {projection.pctOfCirculating !== null ? (
              <> · {tc("ofCirculating", { pct: f.pct(projection.pctOfCirculating, 2) })}</>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2 pb-1 text-xs">
          <ChangeBadge change={projection.change} locale={f.locale} />
          <span className="text-muted">{tch(projection.change.period)}</span>
        </div>
      </div>
      <EChart option={option} className="mt-3 h-[170px]" ariaLabel={title} />
      <p className="mt-3 text-[13px] text-muted">{note === "buyback"
          ? t("projection.methodBuyback")
          : note === "net"
            ? t("projection.methodNet", { days: projection.windowDays })
            : projection.windowDays < 30
              ? t("projection.methodDays", { days: projection.windowDays })
              : t("projection.method")}</p>
    </Panel>
  );
}
