import { ArrowDownRight, ArrowUpRight, Building2, CalendarDays, Coins, Flame, Info, ShieldAlert, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { OpportunityCard } from "@/components/opportunities/OpportunityCard";
import { OpportunityTable } from "@/components/opportunities/OpportunityTable";
import type { AppLocale } from "@/i18n/routing";
import { loadCryptoOpportunities } from "@/lib/data";
import { formatDateTimeUtc, formatPct, formatUsdCompact } from "@/lib/format";
import { BASES, RULES, hotWithin, movesWithin, type CryptoItem } from "@/lib/opportunities";
import { alternateLanguages, localePath } from "@/lib/site";
import { TOKENS } from "@/tokens";

export async function generateMetadata({ params }: PageProps<"/[locale]/opportunities">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "opportunities" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: { canonical: localePath(locale as AppLocale, "opportunities"), languages: alternateLanguages("opportunities") },
  };
}

/** Crypto (violet) and stocks (teal) opportunity indicator, from fundamentals. */
export default async function OpportunitiesPage({ params }: PageProps<"/[locale]/opportunities">) {
  const { locale: l } = await params;
  const locale = l as AppLocale;
  const t = await getTranslations("opportunities");
  const loaded = loadCryptoOpportunities();
  const items = loaded?.data.items ?? [];
  const history = loaded?.history ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const of = (status: CryptoItem["status"]) =>
    items.filter((i) => i.status === status).sort((a, b) => (a.valuationScore ?? 100) - (b.valuationScore ?? 100));
  const hot = of("hot");
  const near = of("near");
  // Only tokens that meet at least three bases are shown; they come and go with each update.
  const listed = [...hot, ...near];
  const discarded = items.length - listed.length;
  const week = hotWithin(history, 7);
  const month = hotWithin(history, 30);
  const moves = movesWithin(history, 7, "listed");
  const days = history.length;
  const pct = (v: number) => formatPct(v * 100, locale, 0);
  const symbol = (id: string) => byId.get(id)?.symbol ?? id;

  const ruleText: Record<(typeof BASES)[number], string> = {
    revenue: t("bases.revenue.rule", { min: formatUsdCompact(RULES.minRevenueAnnual, locale) }),
    burn: t("bases.burn.rule", { min: formatPct(RULES.minHolderYield * 100, locale, 0) }),
    supply: t("bases.supply.rule", { min: pct(RULES.minCirculatingRatio) }),
    cheap: t("bases.cheap.rule", { max: RULES.maxCheapMcRev, peers: RULES.minSectorPeers }),
  };

  return (
    <>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10">
        {/* ---------- Hero ---------- */}
        <section className="fade-up">
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-blaze-2">{t("eyebrow")}</p>
          <h1 className="mt-2 max-w-[760px] text-3xl font-semibold tracking-tight sm:text-[40px] sm:leading-[1.1]">{t("title")}</h1>
          <p className="mt-3 max-w-[720px] text-[16px] leading-relaxed text-[var(--body-strong)]">{t("lead")}</p>
          {loaded ? (
            <p className="mt-3 text-[12px] text-muted">{t("updated", { date: formatDateTimeUtc(loaded.data.updatedAt, locale) })}</p>
          ) : null}
        </section>

        {/* ---------- Market switch ---------- */}
        <nav aria-label={t("marketsLabel")} className="mt-6 grid max-w-[520px] grid-cols-2 gap-2">
          <a href="#crypto" className="flex items-center gap-2 rounded-xl bg-[var(--accent-violet)]/15 px-4 py-3 text-[14px] font-semibold text-text ring-1 ring-[var(--accent-violet)]/50">
            <Coins className="size-4 text-[var(--accent-violet)]" aria-hidden="true" />
            {t("markets.crypto")}
            <span className="ml-auto rounded-full bg-[var(--accent-violet)]/25 px-2 py-0.5 text-[11px] tabular-nums">{listed.length}</span>
          </a>
          <a href="#stocks" className="flex items-center gap-2 rounded-xl bg-teal-400/[0.06] px-4 py-3 text-[14px] font-semibold text-teal-100/80 ring-1 ring-teal-400/25 hover:ring-teal-400/50">
            <Building2 className="size-4 text-teal-300" aria-hidden="true" />
            {t("markets.stocks")}
            <span className="ml-auto rounded-full bg-teal-400/15 px-2 py-0.5 text-[11px] text-teal-200">{t("soon")}</span>
          </a>
        </nav>

        <div id="crypto" className="mt-8 scroll-mt-28 space-y-10">
          {/* ---------- Bases legend + counts ---------- */}
          <section className="panel panel-blaze p-5 sm:p-6" aria-labelledby="bases-title">
            <h2 id="bases-title" className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t("basesTitle")}
            </h2>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {BASES.map((b, n) => (
                <li key={b} className="rounded-xl bg-surface-2/60 p-3.5">
                  <p className="flex items-center gap-2 text-[14px] font-semibold text-text">
                    <span className="inline-flex size-5 items-center justify-center rounded-md bg-[var(--accent-violet)]/25 text-[11px]">{n + 1}</span>
                    {t(`bases.${b}.title`)}
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{ruleText[b]}</p>
                </li>
              ))}
            </ol>
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-4">
              {[
                { k: "hot", v: hot.length, cls: "text-orange-200" },
                { k: "near", v: near.length, cls: "text-amber-200" },
                { k: "discarded", v: discarded, cls: "text-muted" },
                { k: "universe", v: items.length, cls: "text-text" },
              ].map((s) => (
                <div key={s.k}>
                  <dt className="text-[12px] text-muted">{t(`counts.${s.k}`)}</dt>
                  <dd className={`mt-0.5 text-2xl font-semibold tabular-nums ${s.cls}`}>{s.v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* ---------- HOT today ---------- */}
          <section aria-labelledby="hot-title">
            <h2 id="hot-title" className="flex items-center gap-2 text-xl font-semibold">
              <Flame className="size-5 text-orange-300" aria-hidden="true" />
              {t("hotTitle")}
            </h2>
            <p className="mt-1 text-[13px] text-muted">{t("hotNote")}</p>
            {hot.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {hot.map((i, n) => (
                  <OpportunityCard key={i.id} item={i} index={n} />
                ))}
              </div>
            ) : (
              <p className="panel mt-4 p-5 text-[14px] text-muted">{t("hotEmpty")}</p>
            )}
          </section>

          {/* ---------- Week / month / moves ---------- */}
          <section className="grid gap-3 lg:grid-cols-3" aria-label={t("historyLabel")}>
            {[
              { title: t("weekTitle"), list: week, span: 7 },
              { title: t("monthTitle"), list: month, span: 30 },
            ].map((block) => (
              <div key={block.span} className="panel p-5">
                <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                  <CalendarDays className="size-4 text-[var(--accent-magenta)]" aria-hidden="true" />
                  {block.title}
                </h3>
                {block.list.length ? (
                  <ul className="mt-3 space-y-1.5">
                    {block.list.slice(0, 8).map((s) => (
                      <li key={s.id} className="flex items-center justify-between text-[13px]">
                        <span className="font-semibold text-text">{symbol(s.id)}</span>
                        <span className="tabular-nums text-muted">{t("daysHot", { days: s.days, of: Math.min(block.span, days) })}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[13px] text-muted">{t("noneYet")}</p>
                )}
              </div>
            ))}
            <div className="panel p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                <Sparkles className="size-4 text-[var(--accent-magenta)]" aria-hidden="true" />
                {t("movesTitle")}
              </h3>
              {days < 2 ? (
                <p className="mt-3 text-[13px] text-muted">{t("movesFilling")}</p>
              ) : (
                <div className="mt-3 space-y-2 text-[13px]">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <ArrowUpRight className="size-4 text-emerald-300" aria-hidden="true" />
                    <span className="text-muted">{t("entered")}</span>
                    {moves.entered.length ? moves.entered.map((id) => <span key={id} className="rounded-md bg-emerald-400/10 px-1.5 py-0.5 font-semibold text-emerald-200">{symbol(id)}</span>) : <span className="text-muted">—</span>}
                  </p>
                  <p className="flex flex-wrap items-center gap-1.5">
                    <ArrowDownRight className="size-4 text-rose-300" aria-hidden="true" />
                    <span className="text-muted">{t("left")}</span>
                    {moves.left.length ? moves.left.map((id) => <span key={id} className="rounded-md bg-rose-400/10 px-1.5 py-0.5 font-semibold text-rose-200">{symbol(id)}</span>) : <span className="text-muted">—</span>}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* ---------- Near / watch ---------- */}
          <section aria-labelledby="near-title">
            <h2 id="near-title" className="text-xl font-semibold">
              {t("nearTitle")} <span className="text-muted">· {near.length}</span>
            </h2>
            <p className="mt-1 text-[13px] text-muted">{t("nearNote")}</p>
            {near.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {near.map((i, n) => (
                  <OpportunityCard key={i.id} item={i} index={n} />
                ))}
              </div>
            ) : (
              <p className="panel mt-4 p-5 text-[14px] text-muted">{t("nearEmpty")}</p>
            )}
          </section>

          {/* ---------- Full table ---------- */}
          <section className="panel p-2 sm:p-3" aria-labelledby="table-title">
            <h2 id="table-title" className="px-3 pt-3 text-[15px] font-semibold">
              {t("tableTitle")}
            </h2>
            <p className="px-3 pb-2 pt-1 text-[12.5px] text-muted">{t("tableNote", { discarded, total: items.length })}</p>
            <OpportunityTable
              items={listed.map((i) => {
                // Tokens with a page here use the same logo as that page.
                const site = i.siteId ? TOKENS.find((tk) => tk.id === i.siteId) : undefined;
                return { ...i, logo: site ? (site.logo ?? null) : i.logo };
              })}
            />
          </section>

          {/* ---------- Excluded ---------- */}
          {loaded?.data.excluded.length ? (
            <details className="panel p-5">
              <summary className="flex cursor-pointer items-center gap-2 text-[14px] font-semibold">
                <ShieldAlert className="size-4 text-amber-300" aria-hidden="true" />
                {t("excludedTitle", { count: loaded.data.excluded.length })}
              </summary>
              <p className="mt-2 text-[12.5px] text-muted">
                {t("excludedNote", {
                  mcap: formatUsdCompact(RULES.minMarketCap, locale),
                  volume: formatUsdCompact(RULES.minVolume24h, locale),
                  years: RULES.minAgeDays / 365,
                })}
              </p>
              <ul className="mt-3 flex flex-wrap gap-2 text-[12.5px]">
                {loaded.data.excluded.map((e) => (
                  <li key={e.id} className="rounded-lg bg-surface-2 px-2.5 py-1">
                    <span className="font-semibold text-text">{e.symbol}</span>{" "}
                    <span className="text-muted">· {e.reasons.map((r) => t(`excludedReason.${r}`)).join(", ")}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>

        {/* ---------- Stocks ---------- */}
        <section id="stocks" className="mt-10 scroll-mt-28 rounded-[1.125rem] border border-teal-400/25 bg-teal-400/[0.04] p-5 sm:p-6" aria-labelledby="stocks-title">
          <h2 id="stocks-title" className="flex items-center gap-2 text-xl font-semibold text-teal-50">
            <Building2 className="size-5 text-teal-300" aria-hidden="true" />
            {t("stocksTitle")}
            <span className="rounded-full bg-teal-400/15 px-2 py-0.5 text-[11px] font-medium text-teal-200">{t("soon")}</span>
          </h2>
          <p className="mt-2 max-w-[760px] text-[14px] leading-relaxed text-teal-50/80">{t("stocksBody")}</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(["profit", "shareholder", "debt", "cheap"] as const).map((b) => (
              <li key={b} className="rounded-xl border border-teal-400/15 bg-teal-400/[0.05] p-3 text-[12.5px] text-teal-50/75">
                <span className="block text-[13px] font-semibold text-teal-50">{t(`stockBases.${b}.title`)}</span>
                {t(`stockBases.${b}.rule`)}
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Method + disclaimer ---------- */}
        <section className="mt-10 panel p-5 text-[13px] leading-relaxed text-muted sm:p-6" aria-labelledby="method-title">
          <h2 id="method-title" className="flex items-center gap-2 text-[15px] font-semibold text-text">
            <Info className="size-4" aria-hidden="true" />
            {t("methodTitle")}
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            {(["universe", "revenue", "burn", "supply", "cheap", "sources"] as const).map((k) => (
              <li key={k}>{t(`method.${k}`, { candidates: loaded?.data.candidates ?? 0, max: RULES.maxUniverse })}</li>
            ))}
          </ul>
          <p className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-amber-100/90">{t("disclaimer")}</p>
        </section>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}
