"use client";

import { ArrowDown, ArrowUp, Check, Flame, Minus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { formatNumber, formatPct, formatUsdCompact } from "@/lib/format";
import { BASES, STATUSES, type CryptoItem } from "@/lib/opportunities";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { tokenColor } from "./tokenColor";

type SortKey = "status" | "symbol" | "revenueAnnual" | "revenueTrend" | "holderYield" | "circulatingRatio" | "mcRev" | "valuationScore" | "marketCap";

const VALUATION_TEXT: Record<NonNullable<CryptoItem["valuation"]>, string> = {
  veryUnder: "text-emerald-300",
  under: "text-emerald-200",
  fair: "text-slate-200",
  expensive: "text-rose-300",
};

/** Every token of the universe, sortable by each metric. */
export function OpportunityTable({ items, hrefs }: { items: CryptoItem[]; hrefs: Record<string, string> }) {
  const t = useTranslations("opportunities");
  const locale = useLocale();
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "status", desc: false });

  const rows = useMemo(() => {
    const value = (i: CryptoItem): number | string => {
      if (sort.key === "status") return STATUSES.indexOf(i.status) * 1000 + (i.valuationScore ?? 100);
      if (sort.key === "symbol") return i.symbol;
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
          onClick={() => setSort({ key, desc: active ? !sort.desc : key !== "symbol" && key !== "mcRev" && key !== "valuationScore" && key !== "status" })}
          className={`inline-flex items-center gap-1 hover:text-text ${active ? "text-text" : ""}`}
        >
          {label}
          {active ? sort.desc ? <ArrowDown className="size-3" aria-hidden="true" /> : <ArrowUp className="size-3" aria-hidden="true" /> : null}
        </button>
      </th>
    );
  };

  const pct = (v: number | null, d = 1) => (v === null ? "—" : formatPct(v * 100, locale, d));

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] text-[13px]">
        <thead className="border-b border-border text-[12px] text-muted">
          <tr>
            {head("symbol", t("table.token"), "left")}
            {head("status", t("table.status"), "left")}
            <th scope="col" className="px-3 py-2.5 text-left font-medium">
              {t("table.bases")}
            </th>
            {head("revenueAnnual", t("table.revenue"))}
            {head("revenueTrend", t("table.trend"))}
            {head("holderYield", t("table.holderYield"))}
            {head("circulatingRatio", t("table.circulating"))}
            {head("mcRev", t("table.mcRev"))}
            {head("valuationScore", t("table.valuation"))}
            {head("marketCap", t("table.marketCap"))}
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id} className="border-b border-border/60 last:border-0 hover:bg-white/[0.02]">
              <td className="px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <TokenBadge symbol={i.symbol} color={tokenColor(i.id)} logo={i.logo ?? undefined} size={22} />
                  {hrefs[i.id] ? (
                    <a href={hrefs[i.id]} className="font-semibold text-text hover:underline">
                      {i.symbol}
                    </a>
                  ) : (
                    <span className="font-semibold text-text">{i.symbol}</span>
                  )}
                  <span className="text-[11px] text-muted">{i.sector}</span>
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
                  {BASES.map((b) => (
                    <span
                      key={b}
                      title={t(`bases.${b}.short`)}
                      className={`inline-flex size-5 items-center justify-center rounded ${i.bases[b] ? "bg-[var(--accent-violet)]/25 text-text" : "bg-white/[0.04] text-muted/50"}`}
                    >
                      {i.bases[b] ? <Check className="size-3" aria-hidden="true" /> : <Minus className="size-3" aria-hidden="true" />}
                      <span className="sr-only">
                        {t(`bases.${b}.short`)}: {i.bases[b] ? t("yes") : t("no")}
                      </span>
                    </span>
                  ))}
                </span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatUsdCompact(i.revenueAnnual, locale)}</td>
              <td className={`px-3 py-2.5 text-right tabular-nums ${i.revenueTrend !== null && i.revenueTrend < 1 ? "text-rose-300" : "text-emerald-300"}`}>
                {i.revenueTrend === null ? "—" : formatPct((i.revenueTrend - 1) * 100, locale, 0, true)}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{pct(i.holderYield)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {pct(i.circulatingRatio, 0)}
                {i.netSupplyYear != null && i.netSupplyYear < 0 ? (
                  <span className="ml-1 text-emerald-300" title={t("table.netSupplyDown")} aria-label={t("table.netSupplyDown")}>
                    ✓
                  </span>
                ) : null}
                {i.vestingDone ? (
                  <span className="ml-1 text-emerald-300" title={t("table.vestingDone")} aria-label={t("table.vestingDone")}>
                    ✓
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{i.mcRev === null ? "—" : `${formatNumber(i.mcRev, locale, 1)}x`}</td>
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
