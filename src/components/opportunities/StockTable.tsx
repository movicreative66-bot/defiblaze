"use client";

import { ArrowDown, ArrowUp, Check, Flame, Minus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatNumber, formatPct, formatUsdCompact } from "@/lib/format";
import { STATUSES, STOCK_BASES, type StockItem } from "@/lib/opportunities";
import { tokenColor } from "./tokenColor";

type SortKey = "status" | "id" | "netMargin" | "revenueGrowth" | "shareholderYield" | "netDebtEbitda" | "pe" | "evEbitda" | "pFcf" | "valuationScore" | "marketCap";

/** Keys where a lower value is better: the first click sorts them ascending. */
const ASCENDING = new Set<SortKey>(["status", "id", "netDebtEbitda", "pe", "evEbitda", "pFcf", "valuationScore"]);

const VALUATION_TEXT: Record<NonNullable<StockItem["valuation"]>, string> = {
  veryUnder: "text-emerald-300",
  under: "text-emerald-200",
  fair: "text-slate-200",
  expensive: "text-rose-300",
};

/** Listed stocks, sortable by each metric. */
export function StockTable({ items, hrefs }: { items: StockItem[]; hrefs: Record<string, string> }) {
  const t = useTranslations("opportunities");
  const locale = useLocale();
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "status", desc: false });

  const rows = useMemo(() => {
    const value = (i: StockItem): number | string => {
      if (sort.key === "status") return STATUSES.indexOf(i.status) * 1000 + (i.valuationScore ?? 100);
      if (sort.key === "id") return i.id;
      if (sort.key === "netDebtEbitda" && i.netDebt <= 0) return -1;
      return i[sort.key] ?? (sort.desc ? -Infinity : Infinity);
    };
    return [...items].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const cmp = typeof va === "string" ? va.localeCompare(String(vb)) : va - (vb as number);
      return sort.desc ? -cmp : cmp;
    });
  }, [items, sort]);

  const head = (key: SortKey, label: string, align: "left" | "right" = "right") => {
    const active = sort.key === key;
    return (
      <th scope="col" className={`whitespace-nowrap px-3 py-2.5 font-medium ${align === "right" ? "text-right" : "text-left"}`} aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}>
        <button
          type="button"
          onClick={() => setSort({ key, desc: active ? !sort.desc : !ASCENDING.has(key) })}
          className={`inline-flex items-center gap-1 hover:text-text ${active ? "text-text" : ""}`}
        >
          {label}
          {active ? sort.desc ? <ArrowDown className="size-3" aria-hidden="true" /> : <ArrowUp className="size-3" aria-hidden="true" /> : null}
        </button>
      </th>
    );
  };

  const pct = (v: number | null, d = 1, sign = false) => (v === null ? "—" : formatPct(v * 100, locale, d, sign));
  const x = (v: number | null) => (v === null ? "—" : formatNumber(v, locale, 1));

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-[13px]">
        <thead className="border-b border-border text-[12px] text-muted">
          <tr>
            {head("id", t("stocks.table.company"), "left")}
            {head("status", t("table.status"), "left")}
            <th scope="col" className="px-3 py-2.5 text-left font-medium">
              {t("table.bases")}
            </th>
            {head("netMargin", t("stocks.table.netMargin"))}
            {head("revenueGrowth", t("stocks.table.growth"))}
            {head("shareholderYield", t("stocks.table.shareholderYield"))}
            {head("netDebtEbitda", t("stocks.table.netDebtEbitda"))}
            {head("pe", t("stocks.table.pe"))}
            {head("evEbitda", t("stocks.table.evEbitda"))}
            {head("pFcf", t("stocks.table.pFcf"))}
            {head("valuationScore", t("table.valuation"))}
            {head("marketCap", t("table.marketCap"))}
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id} className="border-b border-border/60 last:border-0 hover:bg-white/[0.02]">
              <td className="px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <TokenBadge symbol={i.id} color={tokenColor(i.id)} logo={i.logo ?? undefined} size={22} />
                  {hrefs[i.id] ? (
                    <a href={hrefs[i.id]} className="font-semibold text-text hover:underline">
                      {i.id}
                    </a>
                  ) : (
                    <span className="font-semibold text-text">{i.id}</span>
                  )}
                  <span className="max-w-[140px] truncate text-[11px] text-muted">{t(`stocks.sector.${i.sector}`)}</span>
                </span>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${i.status === "hot" ? "text-orange-200" : i.status === "near" ? "text-amber-200" : "text-muted"}`}>
                  {i.status === "hot" ? <Flame className="size-3" aria-hidden="true" /> : null}
                  {t(`status.${i.status}`)}
                </span>
              </td>
              <td className="px-3 py-2.5">
                <span className="flex gap-1">
                  {STOCK_BASES.map((b) => (
                    <span
                      key={b}
                      title={t(`stockBases.${b}.short`)}
                      className={`inline-flex size-5 items-center justify-center rounded ${i.bases[b] ? "bg-teal-400/25 text-text" : "bg-white/[0.04] text-muted/50"}`}
                    >
                      {i.bases[b] ? <Check className="size-3" aria-hidden="true" /> : <Minus className="size-3" aria-hidden="true" />}
                      <span className="sr-only">
                        {t(`stockBases.${b}.short`)}: {i.bases[b] ? t("yes") : t("no")}
                      </span>
                    </span>
                  ))}
                </span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{pct(i.netMargin)}</td>
              <td className={`px-3 py-2.5 text-right tabular-nums ${i.revenueGrowth !== null && i.revenueGrowth < 0 ? "text-rose-300" : "text-emerald-300"}`}>
                {pct(i.revenueGrowth, 0, true)}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{pct(i.shareholderYield)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{i.netDebt <= 0 ? t("stocks.netCash") : x(i.netDebtEbitda)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{x(i.pe)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{x(i.evEbitda)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{x(i.pFcf)}</td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right text-[12px] font-medium ${i.valuation ? VALUATION_TEXT[i.valuation] : "text-muted"}`}>
                {i.valuation ? t(`valuation.${i.valuation}`) : "—"}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums text-muted">{formatUsdCompact(i.marketCap, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
