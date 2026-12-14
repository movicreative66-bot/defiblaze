import { Check, Flame, X } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Spark } from "@/components/ui/Spark";
import { TokenBadge } from "@/components/ui/TokenBadge";
import type { AppLocale } from "@/i18n/routing";
import { formatNumber, formatPct, formatUsdCompact } from "@/lib/format";
import { BASES, RULES, type Base, type CryptoItem } from "@/lib/opportunities";
import { localePath } from "@/lib/site";
import { TOKENS } from "@/tokens";
import { tokenColor } from "./tokenColor";


export function formatPrice(value: number, locale: string): string {
  const digits = value >= 1 ? 2 : value >= 0.01 ? 4 : 6;
  return `$${formatNumber(value, locale, digits, digits)}`;
}

export const STATUS_STYLE: Record<CryptoItem["status"], string> = {
  hot: "bg-gradient-to-r from-orange-500/25 to-pink-500/25 text-orange-200 ring-1 ring-orange-400/40",
  near: "bg-amber-300/10 text-amber-200 ring-1 ring-amber-300/25",
  watch: "bg-surface-2 text-muted ring-1 ring-border",
  none: "bg-surface-2 text-muted/80 ring-1 ring-border",
};

export const VALUATION_STYLE: Record<NonNullable<CryptoItem["valuation"]>, string> = {
  veryUnder: "text-emerald-300 bg-emerald-400/10",
  under: "text-emerald-200 bg-emerald-400/[0.07]",
  fair: "text-slate-200 bg-white/[0.06]",
  expensive: "text-rose-300 bg-rose-400/10",
};

/** Why a base fails, with the number behind it. */
export async function missingReason(item: CryptoItem, base: Base): Promise<string> {
  const t = await getTranslations("opportunities.missing");
  const locale = await getLocale();
  const pct = (v: number, d = 0) => formatPct(v * 100, locale, d);
  switch (base) {
    case "revenue":
      return t("revenueLow", { value: formatUsdCompact(item.revenueAnnual, locale), min: formatUsdCompact(RULES.minRevenueAnnual, locale) });
    case "burn":
      return t("burnLow", { value: pct(item.holderYield, 1), min: pct(RULES.minHolderYield) });
    case "supply":
      if (item.circulatingRatio === null) return t("supplyUnknown");
      return t("supplyLocked", { value: pct(item.circulatingRatio), min: pct(RULES.minCirculatingRatio) });
    case "cheap":
      if (item.mcRev === null) return t("cheapUnknown");
      if (item.mcRev > RULES.maxCheapMcRev)
        return t("cheapMultiple", { value: formatNumber(item.mcRev, locale, 1), max: RULES.maxCheapMcRev });
      return t("cheapPeers", { value: formatNumber(item.mcRev, locale, 1), pct: formatNumber(item.valuationScore ?? 0, locale, 0) });
  }
}

/** Token card: price and 24 h line, the four bases (active ones lit), key ratios and what is missing. */
export async function OpportunityCard({ item, index, compact = false }: { item: CryptoItem; index: number; compact?: boolean }) {
  const t = await getTranslations("opportunities");
  const locale = (await getLocale()) as AppLocale;
  const site = item.siteId ? TOKENS.find((tk) => tk.id === item.siteId) : undefined;
  const up = (item.change24hPct ?? 0) >= 0;
  const missing = BASES.filter((b) => !item.bases[b]);
  const reasons = await Promise.all(missing.map((b) => missingReason(item, b)));

  const body = (
    <>
      <div className="flex items-center gap-3">
        <TokenBadge symbol={item.symbol} color={site?.brandColor ?? tokenColor(item.id)} logo={site ? site.logo : (item.logo ?? undefined)} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-text">{item.symbol}</p>
          <p className="truncate text-[11px] text-muted">
            {item.name} · {item.sector}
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
      <div className="mt-2">
        <Spark values={item.spark} color={up ? "#34d399" : "#fb7185"} delay={index * 50} scale="range" height={compact ? 30 : 40} />
      </div>

      <ul className="mt-3 grid grid-cols-4 gap-1" aria-label={t("basesLabel")}>
        {BASES.map((b) => {
          const on = item.bases[b];
          return (
            <li
              key={b}
              className={`flex items-center justify-center gap-1 rounded-md px-1 py-1 text-[10.5px] font-medium ${on ? "bg-[var(--accent-violet)]/20 text-text ring-1 ring-[var(--accent-violet)]/40" : "bg-transparent text-muted/70 border border-dashed border-border"}`}
              title={on ? t("baseOn", { base: t(`bases.${b}.short`) }) : t("baseOff", { base: t(`bases.${b}.short`) })}
            >
              {on ? <Check className="size-3 shrink-0 text-[var(--accent-violet)]" aria-hidden="true" /> : <X className="size-3 shrink-0" aria-hidden="true" />}
              <span className="truncate">{t(`bases.${b}.short`)}</span>
              <span className="sr-only">{on ? t("yes") : t("no")}</span>
            </li>
          );
        })}
      </ul>

      {!compact ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
          <div>
            <dt className="text-muted">{t("metric.revenue")}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-text">{formatUsdCompact(item.revenueAnnual, locale)}</dd>
          </div>
          <div>
            <dt className="text-muted">{t("metric.holderYield")}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-text">{formatPct(item.holderYield * 100, locale, 1)}</dd>
          </div>
          <div>
            <dt className="text-muted">{t("metric.mcRev")}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-text">{item.mcRev !== null ? `${formatNumber(item.mcRev, locale, 1)}x` : "—"}</dd>
          </div>
        </dl>
      ) : null}

      <div className="mt-auto pt-3">
        {item.valuation ? (
          <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${VALUATION_STYLE[item.valuation]}`}>
            {t(`valuation.${item.valuation}`)}
          </span>
        ) : null}
        {item.netSupplyYear != null && item.netSupplyYear < 0 ? (
          <p className="mt-2 text-[11.5px] leading-snug text-muted">
            <Check className="mr-1 inline size-3 text-emerald-300" aria-hidden="true" />
            {t("netSupplyDown", { value: formatPct(Math.abs(item.netSupplyYear) * 100, locale, 1) })}
          </p>
        ) : null}
        {item.vestingDone ? (
          <p className="mt-2 text-[11.5px] leading-snug text-muted">
            <Check className="mr-1 inline size-3 text-emerald-300" aria-hidden="true" />
            {t("vestingDone")}
          </p>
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
    </>
  );

  return site ? (
    <a href={localePath(locale, site.id)} className="lift panel flex h-full flex-col p-4">
      {body}
    </a>
  ) : (
    <article className="panel flex h-full flex-col p-4">{body}</article>
  );
}
