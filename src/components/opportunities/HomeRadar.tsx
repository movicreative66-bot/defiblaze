import { ArrowRight, Building2, Coins, Flame } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { TokenBadge } from "@/components/ui/TokenBadge";
import type { AppLocale } from "@/i18n/routing";
import { loadCryptoOpportunities, loadStockOpportunities } from "@/lib/data";
import { formatPct } from "@/lib/format";
import type { Valuation } from "@/lib/opportunities";
import { localePath } from "@/lib/site";
import { TOKENS } from "@/tokens";
import { formatPrice } from "./OpportunityCard";
import { tokenColor } from "./tokenColor";

const SHOWN = 6;

interface Row {
  id: string;
  label: string;
  sub: string;
  logo: string | undefined;
  color: string;
  price: number;
  change: number | null;
  valuation: Valuation | null;
}

const VALUATION_TEXT: Record<Valuation, string> = {
  veryUnder: "text-emerald-300",
  under: "text-emerald-200",
  fair: "text-slate-200",
  expensive: "text-rose-300",
};

/** Home block: today's HOT tokens and stocks from the radar, side by side (violet and teal). */
export async function HomeRadar() {
  const t = await getTranslations("opportunities");
  const locale = (await getLocale()) as AppLocale;
  const crypto = loadCryptoOpportunities();
  const stocks = loadStockOpportunities();
  if (!crypto && !stocks) return null;

  const byScore = <T extends { valuationScore: number | null }>(a: T, b: T) => (a.valuationScore ?? 100) - (b.valuationScore ?? 100);
  const cryptoHot = (crypto?.data.items ?? []).filter((i) => i.status === "hot").sort(byScore);
  const stockHot = (stocks?.data.items ?? []).filter((i) => i.status === "hot").sort(byScore);

  const cryptoRows: Row[] = cryptoHot.map((i) => {
    const site = i.siteId ? TOKENS.find((tk) => tk.id === i.siteId) : undefined;
    return {
      id: i.id,
      label: i.symbol,
      sub: i.name,
      logo: site ? site.logo : (i.logo ?? undefined),
      color: site?.brandColor ?? tokenColor(i.id),
      price: i.price,
      change: i.change24hPct,
      valuation: i.valuation,
    };
  });
  const stockRows: Row[] = stockHot.map((i) => ({
    id: i.id,
    label: i.id,
    sub: i.name,
    logo: i.logo ?? undefined,
    color: tokenColor(i.id),
    price: i.price,
    change: i.change24hPct,
    valuation: i.valuation,
  }));

  const column = (kind: "crypto" | "stocks", rows: Row[]) => {
    const violet = kind === "crypto";
    return (
      <div className={`flex flex-col rounded-[1.125rem] border p-4 sm:p-5 ${violet ? "border-[var(--accent-violet)]/30 bg-[var(--accent-violet)]/[0.05]" : "border-teal-400/25 bg-teal-400/[0.04]"}`}>
        <div className="flex items-center gap-2">
          {violet ? <Coins className="size-4 text-[var(--accent-violet)]" aria-hidden="true" /> : <Building2 className="size-4 text-teal-300" aria-hidden="true" />}
          <h3 className="text-[14px] font-semibold text-text">{t(`markets.${kind}`)}</h3>
          <span className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${violet ? "bg-[var(--accent-violet)]/20 text-text" : "bg-teal-400/15 text-teal-100"}`}>
            <Flame className="size-3 text-orange-300" aria-hidden="true" />
            {t("home.count", { count: rows.length })}
          </span>
        </div>
        {rows.length ? (
          <ul className="mt-3 divide-y divide-border/60">
            {rows.slice(0, SHOWN).map((r) => {
              const up = (r.change ?? 0) >= 0;
              return (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <TokenBadge symbol={r.label} color={r.color} logo={r.logo} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-text">{r.label}</p>
                    <p className="truncate text-[11px] text-muted">{r.sub}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[13px] font-semibold tabular-nums text-text">{formatPrice(r.price, locale)}</p>
                    {r.change !== null ? (
                      <p className={`text-[11px] tabular-nums ${up ? "text-emerald-300" : "text-rose-300"}`}>
                        {up ? "▲" : "▼"} {formatPct(Math.abs(r.change), locale, 2)}
                      </p>
                    ) : null}
                  </div>
                  {r.valuation ? (
                    <span className={`hidden w-[118px] shrink-0 text-right text-[11px] font-medium sm:block ${VALUATION_TEXT[r.valuation]}`}>{t(`valuation.${r.valuation}`)}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-[13px] text-muted">{t("home.empty")}</p>
        )}
        <a
          href={`${localePath(locale, "radar")}#${kind}`}
          className={`mt-auto inline-flex items-center gap-1 pt-3 text-[13px] font-medium hover:text-text ${violet ? "text-[var(--accent-violet)]" : "text-teal-300"}`}
        >
          {rows.length > SHOWN ? t("home.more", { count: rows.length - SHOWN }) : t("home.see")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    );
  };

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="home-radar-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="home-radar-title" className="flex items-center gap-2 text-[15px] font-semibold text-text">
            <Flame className="size-4 text-orange-300" aria-hidden="true" />
            {t("home.title")}
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">{t("home.subtitle")}</p>
        </div>
        <a href={localePath(locale, "radar")} className="inline-flex items-center gap-1 text-[13px] font-medium text-blaze-2 hover:text-text">
          {t("home.cta")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {column("crypto", cryptoRows)}
        {column("stocks", stockRows)}
      </div>
      <p className="mt-3 text-[11.5px] text-muted/80">{t("home.note")}</p>
    </section>
  );
}
