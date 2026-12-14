"use client";

import { Flame, TrendingUp, Vault } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Panel } from "../ui/Panel";
import { TokenBadge } from "../ui/TokenBadge";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import { dailyStart, from, type RangeKey } from "./ranges";
import { RangeTabs } from "./RangeTabs";
import { C, baseOption, blazeLine, categoryXAxis, gridBase, tooltipBase, tooltipHtml, tooltipIndex, valueYAxis, verticalFade } from "./theme";
import { useChartFormat } from "./useChartFormat";

const HEIGHT = "h-[240px] sm:h-[280px]";
const RANGES: RangeKey[] = ["30d", "90d", "180d", "1y", "all"];

export interface TrustSeries {
  /** One entry per UTC day, oldest first; balance at the end of the day (forward-filled). */
  dates: string[];
  balances: number[];
}

/**
 * Buyback-trust tokens (JUP): what the Litterbox Trust holds now, how much it grew in 30 days,
 * what has been burned from the initial supply, and its daily balance read on Solana.
 */
export function TrustChart({
  series,
  now,
  circulating,
  burned,
  initialSupply,
  price,
  symbol,
  logo,
}: {
  series: TrustSeries;
  now: number;
  circulating: number | null;
  burned: number;
  initialSupply: number;
  price: number;
  symbol: string;
  logo?: string;
}) {
  const t = useTranslations("trust");
  const f = useChartFormat();
  const [range, setRange] = useState<RangeKey>("1y");
  const title = t("title");
  const n = series.balances.length;
  const ago30 = n > 30 ? series.balances[n - 31] : null;
  const grew30 = ago30 === null ? null : now - ago30;

  const option = useMemo<ChartOption | null>(() => {
    if (n < 2) return null;
    const start = dailyStart(n, range);
    const dates = from(series.dates, start);
    const values = from(series.balances, start);
    return {
      ...baseOption(),
      grid: { ...gridBase(false), left: 4 },
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const prev = i > 0 ? values[i - 1] : start > 0 ? series.balances[start - 1] : null;
        const diff = prev === null ? null : values[i] - prev;
        return tooltipHtml(
          f.tooltipDate(dates[i]),
          [
            { name: t("balance"), color: C.blaze2, value: `${f.compact(values[i])} ${symbol}` },
            ...(diff !== null && Math.abs(diff) >= 1
              ? [{ name: diff > 0 ? t("dayIn") : t("dayOut"), color: diff > 0 ? C.contrast : C.blaze3, value: `${diff > 0 ? "+" : "−"}${f.compact(Math.abs(diff))} ${symbol}` }]
              : []),
          ],
          undefined,
          `≈ ${f.usd(values[i] * price)}`,
        );
      }),
      xAxis: { ...categoryXAxis(dates, (v) => f.axisDate(v)), boundaryGap: false },
      yAxis: valueYAxis((v) => f.axis(v)),
      series: [
        {
          type: "line",
          name: t("balance"),
          data: values,
          showSymbol: false,
          smooth: 0.15,
          lineStyle: { width: 2.2, color: blazeLine() },
          areaStyle: { color: verticalFade(C.blaze2, 0.28, 0) },
        },
      ],
    } satisfies ChartOption;
  }, [n, range, series, f, t, symbol, price]);

  const stats = [
    {
      icon: Vault,
      label: t("now"),
      value: f.compact(now),
      sub: [circulating ? t("ofCirculating", { pct: f.pct((now / circulating) * 100, 1) }) : null, `≈ ${f.usd(now * price)}`].filter(Boolean).join(" · "),
    },
    {
      icon: TrendingUp,
      label: t("grew30"),
      value: grew30 === null ? "—" : `${grew30 >= 0 ? "+" : "−"}${f.compact(Math.abs(grew30))}`,
      sub: grew30 === null ? "" : `≈ ${f.usd(Math.abs(grew30) * price)}`,
    },
    {
      icon: Flame,
      label: t("burned"),
      value: f.compact(burned),
      sub: t("ofInitial", { pct: f.pct((burned / initialSupply) * 100, 1), initial: f.compact(initialSupply) }),
    },
  ];

  return (
    <Panel id="trust" title={title} subtitle={t("subtitle")} blaze actions={<RangeTabs options={RANGES} value={range} onChange={setRange} chartLabel={title} />}>
      <dl className="grid gap-3 sm:grid-cols-3">
        {stats.map(({ icon: Icon, label, value, sub }) => (
          <div key={label} className="rounded-xl border border-border bg-surface-2/60 p-3.5">
            <dt className="flex items-center gap-2 text-[12.5px] text-muted">
              <Icon className="size-4 text-blaze-2" aria-hidden="true" />
              {label}
            </dt>
            <dd className="num mt-1.5 flex items-center gap-1.5 text-[20px] font-bold text-text">
              {value}
              {value !== "—" ? (
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted">
                  {logo ? <TokenBadge symbol={symbol} color="" logo={logo} size={16} /> : null}
                  {symbol}
                </span>
              ) : null}
            </dd>
            {sub ? <dd className="mt-0.5 text-[12px] text-muted">{sub}</dd> : null}
          </div>
        ))}
      </dl>
      <div className="mt-5">
        {option ? <EChart option={option} className={HEIGHT} ariaLabel={title} /> : <ChartEmpty message={t("empty")} className={HEIGHT} />}
      </div>
      <p className="mt-4 text-[12.5px] leading-relaxed text-muted">{t("note")}</p>
    </Panel>
  );
}
