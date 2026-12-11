"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { formatDay } from "@/lib/format";
import type { BurnByChainData } from "@/lib/series";
import { Panel } from "../ui/Panel";
import { EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { C, baseOption } from "./theme";
import { useChartFormat } from "./useChartFormat";

export function BurnByChainChart({ data, symbol }: { data: BurnByChainData; symbol: string }) {
  const t = useTranslations("charts");
  const f = useChartFormat();
  const title = t("burnByChain.title");

  const option = useMemo<ChartOption>(
    () => ({
      ...baseOption(),
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: "rgba(23,23,28,0.96)",
        borderColor: "rgba(255,255,255,0.08)",
        textStyle: { color: C.text, fontSize: 12 },
        extraCssText: "border-radius:12px;",
        formatter: (p: unknown) => {
          const { name, value, percent } = p as { name: string; value: number; percent: number };
          return `${name}<br/><b>${f.compact(value)} ${symbol}</b> · ${f.pct(percent)}`;
        },
      },
      series: [
        {
          type: "pie",
          radius: ["64%", "88%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: false,
          padAngle: 1.5,
          itemStyle: { borderRadius: 4, borderColor: C.surface, borderWidth: 1 },
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: data.items.map((it) => ({ name: it.name, value: it.amount, itemStyle: { color: it.color } })),
        },
      ],
    }),
    [data, f, symbol],
  );

  return (
    <Panel id="burn-by-chain" title={title} subtitle={t("burnByChain.subtitle", { date: formatDay(data.date, f.locale, "medium") })}>
      {data.items.length === 0 ? (
        <p className="flex h-[220px] items-center justify-center text-sm text-muted">{t("burnByChain.empty")}</p>
      ) : (
        <div className="grid items-center gap-5 sm:grid-cols-[200px_minmax(0,1fr)]">
          <div className="relative mx-auto h-[200px] w-[200px]">
            <EChart option={option} className="h-[200px]" ariaLabel={title} />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] uppercase tracking-wider text-muted">{t("total")}</span>
              <span className="num text-xl font-semibold text-blaze">{f.compact(data.total)}</span>
              <span className="text-xs text-muted">{symbol}</span>
            </div>
          </div>
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Chain</th>
                <th scope="col">{symbol}</th>
                <th scope="col">{t("burnByChain.share")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((it) => (
                <tr key={it.id}>
                  <th scope="row" className="w-full py-2 pr-3 text-left font-normal">
                    <span className="flex items-center gap-2.5">
                      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: it.color }} aria-hidden="true" />
                      <span className="text-text">{it.name}</span>
                    </span>
                  </th>
                  <td className="num whitespace-nowrap py-2 pr-3 text-right text-text">{f.compact(it.amount)}</td>
                  <td className="num w-16 whitespace-nowrap py-2 text-right text-muted">{f.pct(it.pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
