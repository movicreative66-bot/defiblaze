"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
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

/** Issuance (up) against burn (down) per day, the net change, and averages over several windows. */
export function SupplyBalanceChart({
  data,
  windows,
  symbol,
  subtitle,
  note,
  labels = {},
}: {
  data: SupplyBalanceData;
  windows: SupplyWindow[];
  symbol: string;
  /** Per-token texts; `{symbol}` in the subtitle is replaced. */
  subtitle?: string;
  note?: string;
  /** Per-token names (e.g. "released" instead of "issuance"); `split` takes {issued} and {burned}. */
  labels?: Partial<Record<"title" | "issuance" | "burn" | "inflationary" | "deflationary" | "split", string>>;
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

  const fmt = (v: number) => formatCompact(Math.abs(v), locale);

  return (
    <Panel
      id="supply-balance"
      title={title}
      subtitle={subtitle ? subtitle.replace("{symbol}", symbol) : t("subtitle", { symbol })}
      actions={<RangeTabs options={GROUPED_RANGES} value={range} onChange={setRange} chartLabel={title} />}
    >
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
      {option ? (
        <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
      ) : (
        <ChartEmpty message={t("noData")} className={HEIGHT} />
      )}
      <p className="mt-3 text-[12px] leading-relaxed text-muted">{note ?? t("note")}</p>
    </Panel>
  );
}
