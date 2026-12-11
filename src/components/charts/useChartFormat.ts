"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { formatAxis, formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import type { Granularity } from "@/lib/series";

/** Locale-bound formatters shared by the charts (stable between renders). */
export function useChartFormat() {
  const locale = useLocale();
  const tg = useTranslations("grouping");

  return useMemo(
    () => ({
      locale,
      axisDate: (value: string | number, g: Granularity = "day") =>
        g === "month" ? formatDay(String(value), locale, "month") : formatDay(String(value), locale, "short"),
      tooltipDate: (value: string, g: Granularity = "day", partial = false) => {
        const base =
          g === "month"
            ? formatDay(value, locale, "month")
            : g === "week"
              ? tg("weekOf", { date: formatDay(value, locale, "medium") })
              : formatDay(value, locale, "medium");
        return partial ? `${base} · ${tg("partial")}` : base;
      },
      monthShort: (day: string) =>
        new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)),
      compact: (v: number) => formatCompact(v, locale),
      axis: (v: number) => formatAxis(v, locale),
      axisUsd: (v: number) => `${v < 0 ? "-" : ""}$${formatAxis(Math.abs(v), locale)}`,
      usd: (v: number) => formatUsdCompact(v, locale),
      pct: (v: number, digits = 1) => formatPct(v, locale, digits),
      granularityLabel: (g: Granularity) => tg(g),
    }),
    [locale, tg],
  );
}
