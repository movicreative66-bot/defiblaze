import { Check, Flame, X } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Spark } from "@/components/ui/Spark";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatNumber, formatPct, formatUsdCompact } from "@/lib/format";
import { STOCK_BASES, STOCK_RULES, type StockBase, type StockItem } from "@/lib/opportunities";
import type { AppLocale } from "@/i18n/routing";
import { stockSlugs } from "@/lib/radar-pages";
import { localePath } from "@/lib/site";
import { STATUS_STYLE, VALUATION_STYLE, formatPrice } from "./OpportunityCard";
import { tokenColor } from "./tokenColor";

/** Why a stock base fails, with the number behind it. */
export async function stockMissingReason(item: StockItem, base: StockBase): Promise<string> {
  const t = await getTranslations("opportunities.stocks.missing");
  const locale = await getLocale();
  const x = (v: number) => `${formatNumber(v, locale, 1)}x`;
  switch (base) {
    case "profit":
      return item.netIncome <= 0
        ? t("loss", { value: formatUsdCompact(item.netIncome, locale) })
        : t("fcfNegative", { value: formatUsdCompact(item.freeCashFlow, locale) });
    case "shareholder":
      return t("shareholderLow", { value: formatPct(item.shareholderYield * 100, locale, 1), min: formatPct(STOCK_RULES.minShareholderYield * 100, locale, 0) });
    case "debt":
      return item.netDebtEbitda === null
        ? t("debtNoEbitda", { value: formatUsdCompact(item.netDebt, locale) })
        : t("debtHigh", { value: x(item.netDebtEbitda), max: `${STOCK_RULES.maxNetDebtEbitda}x` });
    case "cheap":
      if (item.pe === null) return t("cheapNoProfit");
      if (item.pe > STOCK_RULES.maxCheapPe) return t("cheapPe", { value: formatNumber(item.pe, locale, 1), max: STOCK_RULES.maxCheapPe });
      return t("cheapPeers", { value: formatNumber(item.pe, locale, 1), pct: formatNumber(item.valuationScore ?? 0, locale, 0) });
  }
}

/** Stock card (teal): token price and 24 h line, the four bases, key ratios and what is missing. */
export async function StockCard({ item, index }: { item: StockItem; index: number }) {
  const t = await getTranslations("opportunities");
  const locale = await getLocale();
  const up = (item.change24hPct ?? 0) >= 0;
  const missing = STOCK_BASES.filter((b) => !item.bases[b]);
  const reasons = await Promise.all(missing.map((b) => stockMissingReason(item, b)));

  return (
    <a href={localePath(locale as AppLocale, "radar", "stock", stockSlugs().get(item.id) ?? "")} className="lift flex h-full flex-col rounded-[1.125rem] border border-teal-400/20 bg-[linear-gradient(180deg,rgba(45,212,191,0.06),rgba(45,212,191,0.015))] p-4">
      <div className="flex items-center gap-3">
        <TokenBadge symbol={item.id} color={tokenColor(item.id)} logo={item.logo ?? undefined} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-text">{item.id}</p>
          <p className="truncate text-[11px] text-muted">
            {item.name} · {t(`stocks.sector.${item.sector}`)}
          </p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[item.status]}`}>
          {item.status === "hot" ? <Flame className="size-3" aria-hidden="true" /> : null}
          {t(`status.${item.status}`)}
        </span>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <p className="text-[22px] font-semibold leading-none tabular-nums text-text">{formatPrice(item.price, locale)}</p>
        {item.change24hPct !== null ? (
          <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-medium tabular-nums ${up ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>
            {up ? "▲" : "▼"} {formatPct(Math.abs(item.change24hPct), locale, 2)}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[10.5px] text-muted/80">{t("stocks.priceFrom", { symbol: item.token.symbol, issuer: item.token.issuer })}</p>
      <div className="mt-1.5">
        <Spark values={item.spark} color={up ? "#34d399" : "#fb7185"} delay={index * 50} scale="range" height={40} />
      </div>

      <ul className="mt-3 grid grid-cols-4 gap-1" aria-label={t("basesLabel")}>
        {STOCK_BASES.map((b) => {
          const on = item.bases[b];
          const label = t(`stockBases.${b}.short`);
          return (
            <li
              key={b}
              className={`flex items-center justify-center gap-1 rounded-md px-1 py-1 text-[10.5px] font-medium ${on ? "bg-teal-400/15 text-text ring-1 ring-teal-400/40" : "border border-dashed border-border bg-transparent text-muted/70"}`}
              title={on ? t("baseOn", { base: label }) : t("baseOff", { base: label })}
            >
              {on ? <Check className="size-3 shrink-0 text-teal-300" aria-hidden="true" /> : <X className="size-3 shrink-0" aria-hidden="true" />}
              <span className="truncate">{label}</span>
              <span className="sr-only">{on ? t("yes") : t("no")}</span>
            </li>
          );
        })}
      </ul>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
        <div>
          <dt className="text-muted">{t("stocks.metric.pe")}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-text">{item.pe !== null ? formatNumber(item.pe, locale, 1) : "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">{t("stocks.metric.shareholderYield")}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-text">{formatPct(item.shareholderYield * 100, locale, 1)}</dd>
        </div>
        <div>
          <dt className="text-muted">{t("stocks.metric.netDebtEbitda")}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-text">
            {item.netDebt <= 0 ? t("stocks.netCash") : item.netDebtEbitda !== null ? `${formatNumber(item.netDebtEbitda, locale, 1)}x` : "—"}
          </dd>
        </div>
      </dl>

      <div className="mt-auto pt-3">
        {item.valuation ? (
          <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${VALUATION_STYLE[item.valuation]}`}>{t(`valuation.${item.valuation}`)}</span>
        ) : null}
        {reasons.length ? (
          <ul className="mt-2 space-y-0.5 text-[11.5px] leading-snug text-muted">
            {reasons.map((r, i) => (
              <li key={missing[i]}>
                <span className="font-medium text-amber-200/90">{t("missingPrefix")}</span> {r}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </a>
  );
}
