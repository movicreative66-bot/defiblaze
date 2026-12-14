import { ArrowRight, BadgeDollarSign, Building2, Coins, Flame, Percent, Repeat2, ShieldCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { TokenBadge } from "@/components/ui/TokenBadge";
import type { AppLocale } from "@/i18n/routing";
import { loadCryptoOpportunities, loadStockOpportunities } from "@/lib/data";
import { formatPct } from "@/lib/format";
import type { Valuation } from "@/lib/opportunities";
import { cryptoSlugs, stockSlugs } from "@/lib/radar-pages";
import { localePath } from "@/lib/site";
import { TOKENS } from "@/tokens";
import { formatPrice } from "./OpportunityCard";
import { tokenColor } from "./tokenColor";

interface Row {
  kind: "crypto" | "stocks";
  id: string;
  label: string;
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

/** "HOT" in fire red with two flickering flames. */
function HotFire({ className = "" }: { className?: string }) {
  return (
    <span className={`hot-fire ${className}`}>
      <Flame className="hot-flame" aria-hidden="true" />
      <span className="hot-fire-text">HOT</span>
      <Flame className="hot-flame hot-flame-b" aria-hidden="true" />
    </span>
  );
}

/**
 * Home block under the burn hero, in the same style but smaller: how many tokens and stocks are HOT
 * on the radar today, and the cheapest of each (violet = crypto, teal = stocks).
 */
export async function HomeRadar() {
  const t = await getTranslations("opportunities");
  const locale = (await getLocale()) as AppLocale;
  const crypto = loadCryptoOpportunities();
  const stocks = loadStockOpportunities();
  if (!crypto && !stocks) return null;

  const byScore = <T extends { valuationScore: number | null }>(a: T, b: T) => (a.valuationScore ?? 100) - (b.valuationScore ?? 100);
  const cryptoHot = (crypto?.data.items ?? []).filter((i) => i.status === "hot").sort(byScore);
  const stockHot = (stocks?.data.items ?? []).filter((i) => i.status === "hot").sort(byScore);

  const cryptoRows: Row[] = cryptoHot.slice(0, 2).map((i) => {
    const site = i.siteId ? TOKENS.find((tk) => tk.id === i.siteId) : undefined;
    return {
      kind: "crypto",
      id: i.id,
      label: i.symbol,
      logo: site ? site.logo : (i.logo ?? undefined),
      color: site?.brandColor ?? tokenColor(i.id),
      price: i.price,
      change: i.change24hPct,
      valuation: i.valuation,
    };
  });
  const stockRows: Row[] = stockHot.slice(0, 4 - cryptoRows.length).map((i) => ({
    kind: "stocks",
    id: i.id,
    label: i.id,
    logo: i.logo ?? undefined,
    color: tokenColor(i.id),
    price: i.price,
    change: i.change24hPct,
    valuation: i.valuation,
  }));
  const radar = localePath(locale, "radar");

  return (
    <section className="today-hero panel relative px-5 py-6 sm:px-8 sm:py-7" aria-labelledby="home-radar-title">
      <span className="today-glow today-glow-a" style={{ background: "var(--accent-violet)", width: 320, height: 320, opacity: 0.35 }} aria-hidden="true" />
      <span className="today-glow today-glow-b" style={{ background: "#2dd4bf", width: 300, height: 300, opacity: 0.22 }} aria-hidden="true" />
      <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-bg/40 px-3 py-1 text-[12px] font-medium text-muted backdrop-blur">
            <span className="live-dot size-2 rounded-full bg-teal-300" aria-hidden="true" />
            {t("home.eyebrow")}
          </p>
          <h2 id="home-radar-title" className="mt-3 flex flex-wrap items-center gap-x-2.5 text-[26px] font-semibold leading-tight tracking-tight sm:text-[34px]">
            <HotFire />
            <span className="bg-[linear-gradient(90deg,var(--accent-violet),#2dd4bf)] bg-clip-text text-transparent">{t("home.titleRest")}</span>
          </h2>
          {/* Micro box: the four bases at a glance. */}
          <ul
            className="mt-3 inline-flex flex-wrap gap-1.5 rounded-xl border border-orange-400/30 bg-[linear-gradient(135deg,rgba(255,60,30,0.12),rgba(255,150,60,0.05))] p-1.5 shadow-[0_0_18px_-8px_rgba(255,70,30,0.7)]"
            aria-label={t("home.basesLabel")}
          >
            {(
              [
                ["revenue", BadgeDollarSign],
                ["buyback", Repeat2],
                ["healthy", ShieldCheck],
                ["cheap", Percent],
              ] as const
            ).map(([k, Icon]) => (
              <li key={k} className="inline-flex items-center gap-1 rounded-lg bg-bg/50 px-2 py-1 text-[12px] font-medium text-orange-50">
                <Icon className="size-3.5 text-orange-300" aria-hidden="true" />
                {t(`home.bases.${k}`)}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-3">
            {[
              { kind: "crypto" as const, n: cryptoHot.length, icon: <Coins className="size-3.5 text-[var(--accent-violet)]" aria-hidden="true" /> },
              { kind: "stocks" as const, n: stockHot.length, icon: <Building2 className="size-3.5 text-teal-300" aria-hidden="true" /> },
            ].map((c) => (
              <a key={c.kind} href={`${radar}#${c.kind}`} className="group">
                <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.14em] text-muted group-hover:text-text">
                  {c.icon}
                  {t(`markets.${c.kind}`)}
                </p>
                <p className="mt-1 text-[34px] font-semibold leading-none tabular-nums text-text sm:text-[40px]">
                  {c.n}
                  <HotFire className="ml-1.5 text-[15px]" />
                </p>
              </a>
            ))}
            <a href={radar} className="inline-flex items-center gap-1 pb-1 text-[13px] font-medium text-teal-300 hover:text-text">
              {t("home.cta")}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <ol className="space-y-2" aria-label={t("home.podium")}>
          {[...cryptoRows, ...stockRows].map((r) => {
            const up = (r.change ?? 0) >= 0;
            const violet = r.kind === "crypto";
            return (
              <li key={`${r.kind}-${r.id}`}>
                <a
                  href={
                    r.kind === "crypto"
                      ? localePath(locale, "radar", "token", cryptoSlugs().get(r.id) ?? "")
                      : localePath(locale, "radar", "stock", stockSlugs().get(r.id) ?? "")
                  }
                  className="lift flex items-center gap-3 rounded-2xl border border-border bg-bg/45 p-2.5 backdrop-blur">
                  <span className={`h-7 w-1 shrink-0 rounded-full ${violet ? "bg-[var(--accent-violet)]" : "bg-teal-300"}`} aria-hidden="true" />
                  <TokenBadge symbol={r.label} color={r.color} logo={r.logo} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-text">{r.label}</span>
                    <span className={`block truncate text-[11px] ${r.valuation ? VALUATION_TEXT[r.valuation] : "text-muted"}`}>
                      {t(`home.kind.${r.kind}`)} · {r.valuation ? t(`valuation.${r.valuation}`) : "—"}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[14px] font-semibold tabular-nums text-text">{formatPrice(r.price, locale)}</span>
                    {r.change !== null ? (
                      <span className={`block text-[11px] tabular-nums ${up ? "text-emerald-300" : "text-rose-300"}`}>
                        {up ? "▲" : "▼"} {formatPct(Math.abs(r.change), locale, 2)}
                      </span>
                    ) : null}
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-4 text-[11.5px] text-muted/80">{t("home.note")}</p>
    </section>
  );
}
