"use client";

import { CalendarClock, Lock, Unlock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { formatDay } from "@/lib/format";
import type { Unlocks } from "@/lib/schemas";
import { Panel } from "../ui/Panel";
import { TokenBadge } from "../ui/TokenBadge";
import { ChartEmpty, EChart } from "./EChart";
import type { ChartOption } from "./echarts-setup";
import {
  C,
  baseOption,
  blazeLine,
  categoryXAxis,
  gridBase,
  legendBase,
  tooltipBase,
  tooltipHtml,
  tooltipIndex,
  valueYAxis,
  withAlpha,
  type TooltipRow,
} from "./theme";
import { useChartFormat } from "./useChartFormat";

const HEIGHT = "h-[240px] sm:h-[260px]";

/**
 * Unlock calendar: measured monthly unlocks of the locked wallet (bars) followed by the next
 * months, estimated from that history (ghost bars at the median, range in the tooltip and cards).
 */
export function UnlocksChart({
  data,
  symbol,
  label,
  logo,
}: {
  data: Unlocks;
  symbol: string;
  label: string;
  logo?: string;
}) {
  const t = useTranslations("unlocks");
  const f = useChartFormat();
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const title = t("title");
  const measuredName = t("measured");
  const estimatedName = t("estimated");

  const released = data.history.reduce((s, h) => s + h.amount, 0);
  const last = data.history.at(-1);
  const next = data.upcoming[0];
  const tokens = (v: number) => `${f.compact(v)} ${symbol}`;

  const option = useMemo<ChartOption | null>(() => {
    if (data.history.length === 0) return null;
    // One category per month: measured ones, then the estimated ones.
    const months = [...data.history.map((h) => h.date), ...data.upcoming.map((u) => u.estimatedDate)];
    const measured = [...data.history.map((h) => h.amount), ...data.upcoming.map(() => null)];
    const estimated = [...data.history.map(() => null), ...data.upcoming.map((u) => u.median)];
    const isOn = (n: string) => selected[n] !== false;
    return {
      ...baseOption(),
      grid: { ...gridBase(), bottom: 46 },
      legend: legendBase([measuredName, estimatedName], selected),
      tooltip: tooltipBase((p) => {
        const i = tooltipIndex(p);
        const rows: TooltipRow[] = [];
        const h = data.history[i];
        const u = data.upcoming[i - data.history.length];
        if (h && isOn(measuredName)) {
          rows.push({ name: measuredName, color: C.blaze2, value: tokens(h.amount) });
          return tooltipHtml(f.tooltipDate(h.date), rows, undefined, t("transfers", { count: h.transfers, recipients: h.recipients }));
        }
        if (u && isOn(estimatedName)) {
          rows.push({ name: t("median"), color: C.contrast, value: u.median === null ? "—" : tokens(u.median) });
          const note = u.low !== null && u.high !== null ? t("range", { low: tokens(u.low), high: tokens(u.high) }) : t("noEstimate");
          return tooltipHtml(`${f.tooltipDate(u.estimatedDate)} · ${t("estimatedShort")}`, rows, undefined, note);
        }
        return tooltipHtml(f.tooltipDate(months[i]), rows);
      }),
      xAxis: categoryXAxis(months, (v) => formatDay(String(v), f.locale, "month")),
      yAxis: valueYAxis((v) => f.axis(v)),
      series: [
        {
          type: "bar",
          name: measuredName,
          stack: "u",
          data: measured,
          barMaxWidth: 26,
          itemStyle: { color: { ...blazeLine(), x2: 0, y2: 1, x: 0, y: 0 }, borderRadius: [4, 4, 0, 0] },
        },
        {
          type: "bar",
          name: estimatedName,
          stack: "u",
          data: estimated,
          barMaxWidth: 26,
          itemStyle: {
            color: withAlpha(C.contrast, 0.16),
            borderColor: withAlpha(C.contrast, 0.85),
            borderWidth: 1,
            borderType: "dashed",
            borderRadius: [4, 4, 0, 0],
          },
        },
      ],
    } satisfies ChartOption;
    // `tokens` only depends on f and symbol.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, selected, f, measuredName, estimatedName, symbol, t]);

  const stats = [
    {
      icon: Lock,
      label: t("lockedNow"),
      value: f.compact(data.lockedNow),
      unit: true,
      sub: t("ofGenesis", { genesis: tokens(data.genesisAmount) }),
    },
    { icon: Unlock, label: t("released"), value: f.compact(released), unit: true, sub: t("months", { count: data.history.length }) },
    {
      icon: CalendarClock,
      label: t("next"),
      value: next ? formatDay(next.estimatedDate, f.locale, "medium") : "—",
      unit: false,
      sub: next?.median != null ? t("aroundMedian", { value: tokens(next.median) }) : t("noEstimate"),
    },
  ];

  return (
    <Panel id="unlocks" title={title} subtitle={t("subtitle", { label, symbol })}>
      <dl className="grid gap-3 sm:grid-cols-3">
        {stats.map(({ icon: Icon, label: l, value, unit, sub }) => (
          <div key={l} className="rounded-xl border border-border bg-surface-2/60 p-3.5">
            <dt className="flex items-center gap-2 text-[12.5px] text-muted">
              <Icon className="size-4 text-blaze-2" aria-hidden="true" />
              {l}
            </dt>
            <dd className="num mt-1.5 flex items-center gap-1.5 text-[20px] font-bold text-text">
              {value}
              {unit ? (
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
        {option ? (
          <EChart option={option} className={HEIGHT} ariaLabel={title} onLegendChange={setSelected} />
        ) : (
          <ChartEmpty message={t("empty")} className={HEIGHT} />
        )}
      </div>

      {data.upcoming.length > 0 ? (
        <div className="mt-5">
          <h3 className="text-[13px] font-semibold text-text">{t("upcomingTitle")}</h3>
          <ol className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            {data.upcoming.map((u) => (
              <li
                key={u.month}
                className="rounded-xl border border-dashed p-3"
                style={{ borderColor: "color-mix(in srgb, var(--chart-contrast) 45%, transparent)" }}
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--chart-contrast)" }}>{t("estimatedShort")}</p>
                <p className="mt-1 text-[14px] font-semibold text-text">{formatDay(u.estimatedDate, f.locale, "medium")}</p>
                <p className="num mt-1 text-[12px] text-muted">
                  {u.low !== null && u.high !== null ? `${f.compact(u.low)} – ${f.compact(u.high)} ${symbol}` : t("noEstimate")}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {last ? (
        <p className="mt-4 text-[12.5px] leading-relaxed text-muted">
          {t("method", {
            months: data.basisMonths,
            last: formatDay(last.date, f.locale, "medium"),
            amount: tokens(last.amount),
          })}
        </p>
      ) : null}
    </Panel>
  );
}
