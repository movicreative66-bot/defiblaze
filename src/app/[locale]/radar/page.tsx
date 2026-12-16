import {
  ArrowDown,
  ArrowDownRight,
  ArrowUpRight,
  BadgeDollarSign,
  Building2,
  CalendarDays,
  Coins,
  Flame,
  Info,
  Percent,
  Radar,
  Repeat2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { OpportunityCard } from "@/components/opportunities/OpportunityCard";
import { OpportunityTable } from "@/components/opportunities/OpportunityTable";
import { RadarFloat, type FloatBubble } from "@/components/opportunities/RadarFloat";
import { RadarSearchSection } from "@/components/opportunities/RadarSearchSection";
import { StocksSection } from "@/components/opportunities/StocksSection";
import type { AppLocale } from "@/i18n/routing";
import { loadCryptoOpportunities, loadStockOpportunities } from "@/lib/data";
import { formatCompact, formatDateTimeUtc, formatPct, formatUsdCompact } from "@/lib/format";
import { BASES, RULES, STOCK_RULES, hotWithin, movesWithin, type CryptoItem } from "@/lib/opportunities";
import { cryptoSlugs, stockSlugs } from "@/lib/radar-pages";
import { localePath } from "@/lib/site";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { datasetLd, pageMetadata } from "@/lib/seo";
import { TOKENS } from "@/tokens";

const BASE_ICON = { revenue: BadgeDollarSign, burn: Repeat2, supply: ShieldCheck, cheap: Percent } as const;

export async function generateMetadata({ params }: PageProps<"/[locale]/radar">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "opportunities" });
  return pageMetadata({ locale: locale as AppLocale, segments: ["radar"], title: t("metaTitle"), description: t("metaDescription") });
}

/** Crypto (violet) and stocks (teal) opportunity indicator, from fundamentals. */
export default async function RadarPage({ params }: PageProps<"/[locale]/radar">) {
  const { locale: l } = await params;
  const locale = l as AppLocale;
  const t = await getTranslations("opportunities");
  const loaded = loadCryptoOpportunities();
  const stocks = loadStockOpportunities();
  const stocksListed = stocks?.data.items.filter((i) => i.status === "hot" || i.status === "near").length ?? 0;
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

  // Plain-words version of each base, for the side panel (the exact rule stays one click away).
  const simpleText: Record<(typeof BASES)[number], string> = {
    revenue: t("bases.revenue.simple", { min: `US$${formatCompact(RULES.minRevenueAnnual / 1e6, locale)}M` }),
    burn: t("bases.burn.simple", { min: formatPct(RULES.minHolderYield * 100, locale, 0) }),
    supply: t("bases.supply.simple", { min: pct(RULES.minCirculatingRatio) }),
    cheap: t("bases.cheap.simple"),
  };

  // Shortest version, for the pills under the search.
  const tinyText: Record<(typeof BASES)[number], string> = {
    revenue: t("bases.revenue.tiny", { min: `US$${formatCompact(RULES.minRevenueAnnual / 1e6, locale)}M` }),
    burn: t("bases.burn.tiny", { min: formatPct(RULES.minHolderYield * 100, locale, 0) }),
    supply: t("bases.supply.tiny", { min: pct(RULES.minCirculatingRatio) }),
    cheap: t("bases.cheap.tiny"),
  };

  // Hero bubbles: HOT first, then the ones a base away; crypto and stocks taken in turns.
  const stockItems = stocks?.data.items ?? [];
  const cSlug = cryptoSlugs();
  const sSlug = stockSlugs();
  const cryptoBubbles: FloatBubble[] = [...hot, ...near]
    .filter((i) => i.logo && cSlug.has(i.id))
    .map((i) => ({ key: `c-${i.id}`, href: localePath(locale, "radar", "token", cSlug.get(i.id) as string), logo: i.logo as string, symbol: i.symbol, market: "crypto", hot: i.status === "hot" }));
  const stockBubbles: FloatBubble[] = [...stockItems.filter((i) => i.status === "hot"), ...stockItems.filter((i) => i.status === "near")]
    .filter((i) => i.logo && sSlug.has(i.id))
    .map((i) => ({ key: `s-${i.id}`, href: localePath(locale, "radar", "stock", sSlug.get(i.id) as string), logo: i.logo as string, symbol: i.id, market: "stocks", hot: i.status === "hot" }));
  const bubbles: FloatBubble[] = [];
  for (let k = 0; bubbles.length < 14 && (k < cryptoBubbles.length || k < stockBubbles.length); k++) {
    if (cryptoBubbles[k]) bubbles.push(cryptoBubbles[k]);
    if (stockBubbles[k] && bubbles.length < 14) bubbles.push(stockBubbles[k]);
  }

  const tSeo = await getTranslations("seo");
  const radarUpdated = [loaded?.data.updatedAt, stocks?.data.updatedAt].filter((v): v is string => !!v).sort().at(-1) ?? null;

  return (
    <>
      <PageJsonLd
        locale={locale}
        trail={[{ name: tSeo("crumb.radar"), segments: ["radar"] }]}
        extra={[
          datasetLd({
            locale,
            path: localePath(locale, "radar"),
            name: t("metaTitle").replace(/\s*\|\s*DefiBlaze\s*$/, ""),
            description: `${t("metaDescription")} ${tSeo("radarDatasetNote")}`,
            dateModified: radarUpdated,
          }),
        ]}
      />
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10">
        {/* ---------- Hero: title, markets and search; logos drifting around the radar ---------- */}
        <section className="radar-hero panel relative px-5 py-8 sm:px-8 sm:py-10" aria-labelledby="radar-title">
          <span className="radar-glow radar-glow-a" aria-hidden="true" />
          <span className="radar-glow radar-glow-b" aria-hidden="true" />
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="min-w-0">
              <p className="fade-up inline-flex items-center gap-2 rounded-full border border-border bg-bg/40 px-3 py-1 text-[12px] font-medium text-muted backdrop-blur">
                <Radar className="size-3.5 text-[var(--accent-violet)]" aria-hidden="true" />
                {t("eyebrow")}
              </p>
              <h1 id="radar-title" className="fade-up mt-4 text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]" style={{ ["--d" as string]: "80ms" }}>
                <span className="radar-title-shine">{t("title")}</span>
              </h1>
              <p className="fade-up mt-4 max-w-[620px] text-[15px] leading-relaxed text-[var(--body-strong)]" style={{ ["--d" as string]: "160ms" }}>
                {t("lead")}
              </p>
              {loaded ? (
                <p className="mt-2 text-[12px] text-muted">{t("updated", { date: formatDateTimeUtc(loaded.data.updatedAt, locale) })}</p>
              ) : null}

              {/* Market switch: big buttons */}
              <nav aria-label={t("marketsLabel")} className="fade-up mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" style={{ ["--d" as string]: "240ms" }}>
                {[
                  { href: "#crypto", icon: Coins, label: t("markets.crypto"), sub: t("hero.cryptoSub"), count: listed.length, cls: "radar-market-crypto" },
                  { href: "#stocks", icon: Building2, label: t("markets.stocks"), sub: t("hero.stocksSub"), count: stocksListed, cls: "radar-market-stocks" },
                ].map((m) => (
                  <a key={m.href} href={m.href} className={`radar-market ${m.cls}`}>
                    <span className="radar-market-icon">
                      <m.icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-semibold text-text">{m.label}</span>
                      <span className="block truncate text-[12px] text-muted">{m.sub}</span>
                    </span>
                    <span className="radar-market-count tabular-nums">{m.count}</span>
                    <ArrowDown className="radar-market-arrow size-4" aria-hidden="true" />
                  </a>
                ))}
              </nav>

              <RadarSearchSection crypto={loaded?.data ?? null} stocks={stocks?.data ?? null} hero />
            </div>

            <RadarFloat bubbles={bubbles} label={t("hero.floatLabel")} />
          </div>

          {/* The 4 bases: one quiet row of pills under the search (full rule in each tooltip and in the method). */}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <h2 id="bases-title" className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t("basesTitle")}
            </h2>
            <ol className="contents" aria-labelledby="bases-title">
              {BASES.map((b) => {
                const Icon = BASE_ICON[b];
                return (
                  <li key={b} className="radar-pill" title={`${simpleText[b]} ${ruleText[b]}`}>
                    <Icon className="size-3.5 shrink-0 text-[var(--accent-violet)]" aria-hidden="true" />
                    <span>
                      <span className="font-medium text-text">{t(`bases.${b}.title`)}</span> <span className="text-muted">· {tinyText[b]}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <div id="crypto" className="mt-10 scroll-mt-28 space-y-10">
          {/* ---------- HOT today ---------- */}
          <section aria-labelledby="hot-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="hot-title" className="flex items-center gap-2 text-xl font-semibold">
                  <Flame className="size-5 text-orange-300" aria-hidden="true" />
                  {t("hotTitle")}
                </h2>
                <p className="mt-1 text-[13px] text-muted">{t("hotNote")}</p>
              </div>
              <dl className="flex flex-wrap gap-2 text-[12px]">
                {[
                  { k: "hot", v: hot.length, cls: "text-orange-200" },
                  { k: "near", v: near.length, cls: "text-amber-200" },
                  { k: "discarded", v: discarded, cls: "text-muted" },
                  { k: "universe", v: items.length, cls: "text-text" },
                ].map((c) => (
                  <div key={c.k} className="flex items-center gap-1.5 rounded-full border border-border bg-surface-2/50 px-3 py-1">
                    <dt className="text-muted">{t(`counts.${c.k}`)}</dt>
                    <dd className={`font-semibold tabular-nums ${c.cls}`}>{c.v}</dd>
                  </div>
                ))}
              </dl>
            </div>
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
              hrefs={Object.fromEntries(listed.map((i) => [i.id, localePath(locale, "radar", "token", cryptoSlugs().get(i.id) ?? "")]))}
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
        <StocksSection data={stocks} />

        {/* ---------- Method + disclaimer ---------- */}
        <section id="method" className="mt-10 scroll-mt-28 panel p-5 text-[13px] leading-relaxed text-muted sm:p-6" aria-labelledby="method-title">
          <h2 id="method-title" className="flex items-center gap-2 text-[15px] font-semibold text-text">
            <Info className="size-4" aria-hidden="true" />
            {t("methodTitle")}
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            {(["universe", "revenue", "burn", "supply", "cheap", "sources"] as const).map((k) => (
              <li key={k}>{t(`method.${k}`, { candidates: loaded?.data.candidates ?? 0, max: RULES.maxUniverse })}</li>
            ))}
            {(["universe", "price", "figures", "cheap", "sources"] as const).map((k) => (
              <li key={`s-${k}`}>{t(`stocks.method.${k}`, { candidates: stocks?.data.candidates ?? 0, max: STOCK_RULES.maxUniverse })}</li>
            ))}
          </ul>
          <p className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-amber-100/90">{t("disclaimer")}</p>
        </section>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}
