import { ArrowLeftRight, CalendarDays, ChartPie, Coins, Flame, HandCoins, Landmark, Scale, Sigma, TrendingUp, Vault } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/ads/AdSlot";
import { BurnByChainChart } from "@/components/charts/BurnByChainChart";
import { BurnHistoryChart } from "@/components/charts/BurnHistoryChart";
import { FeesCoverageChart } from "@/components/charts/FeesCoverageChart";
import { ProjectionChart } from "@/components/charts/ProjectionChart";
import { ProtocolFeeTrendChart } from "@/components/charts/ProtocolFeeTrendChart";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { SupplyBalanceChart } from "@/components/charts/SupplyBalanceChart";
import { TvlVolumeChart } from "@/components/charts/TvlVolumeChart";
import { UnlocksChart } from "@/components/charts/UnlocksChart";
import { VolumeByChainChart } from "@/components/charts/VolumeByChainChart";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MockBanner } from "@/components/layout/MockBanner";
import { Sidebar } from "@/components/layout/Sidebar";
import { GasMeter } from "@/components/token/GasMeter";
import { Hero } from "@/components/token/Hero";
import { BurnSources } from "@/components/token/BurnSources";
import { SupplyCompare } from "@/components/token/SupplyCompare";
import { SupplyTarget } from "@/components/token/SupplyTarget";
import { BurnStatus, BuybackStatus, TrustStatus } from "@/components/token/TrustStatus";
import { TrustChart } from "@/components/charts/TrustChart";
import { buildTrustSeries } from "@/lib/trust";
import { BuybackBox } from "@/components/token/BuybackBox";
import { StatCard } from "@/components/ui/StatCard";
import type { AppLocale } from "@/i18n/routing";
import { loadTokenData } from "@/lib/data";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import type { Change } from "@/lib/schemas";
import {
  buildBurnByChain,
  buildBurnHistory,
  buildFees,
  buildGasMeter,
  buildProjection,
  buildProtocolFeeTrend,
  buildRevenue,
  buildTvlVolume,
  buildVolumeByChain,
} from "@/lib/series";
import { alternateLanguages, localePath } from "@/lib/site";
import { buildSupplyCompare, issuesAndBurns, supplyBalanceFor } from "@/lib/supply-compare";
import { enabledTokens, getToken } from "@/tokens";
import type { WordingKey } from "@/tokens/types";

export const dynamicParams = false;

export function generateStaticParams() {
  return enabledTokens().map((t) => ({ token: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/[token]">): Promise<Metadata> {
  const { locale, token: tokenId } = await params;
  const token = getToken(tokenId);
  if (!token) return {};
  const t = await getTranslations({ locale, namespace: "meta" });
  const title = token.wording?.metaTitle?.[locale as AppLocale] ?? t("tokenTitle", { symbol: token.symbol, name: token.name });
  const description = t("tokenDescription", { symbol: token.symbol });
  const url = localePath(locale as AppLocale, token.id);
  return {
    title,
    description,
    alternates: { canonical: url, languages: alternateLanguages(token.id) },
    openGraph: {
      title,
      description,
      url,
      siteName: "DefiBlaze",
      locale: locale === "es" ? "es_ES" : "en_US",
      type: "website",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function TokenPage({ params }: PageProps<"/[locale]/[token]">) {
  const { locale: rawLocale, token: tokenId } = await params;
  const token = getToken(tokenId);
  if (!token) notFound();
  const locale = rawLocale as AppLocale;
  const t = await getTranslations();

  const data = loadTokenData(token.id);
  const { kpis, meta } = data;
  const day = kpis.asOfDay;
  const symbol = token.symbol;
  const s = token.sections;

  const usd = (v: number) => formatUsdCompact(v, locale);
  const compact = (v: number) => formatCompact(v, locale);
  const changeProps = (change: Change) => ({
    change,
    periodLabel: t(`change.${change.period}`),
    naLabel: t("change.na"),
  });

  const { lastDay, ytd, total, projection, measuredFrom } = kpis.burn;
  const m = kpis.market;
  const measuredFromLabel = measuredFrom ? formatDay(measuredFrom, locale, "medium") : null;
  const parts = token.burnParts;
  // Tokens whose burns are all read the same way (ASTER) have nothing to split.
  const breakdown = !parts && (token.burn.indexer === "bep20-burn-address" || token.burn.indexer === "erc20-treasury-buyback")
    ? null
    : parts
    ? t("cards.breakdownParts", {
        a: parts.programmatic[locale],
        x: compact(total.programmatic),
        b: parts.oneTime[locale],
        y: compact(total.oneTime),
      })
    : t("cards.breakdown", { programmatic: compact(total.programmatic), oneTime: compact(total.oneTime) });
  // Market card names: per token when set (e.g. a chain has network fees, not swap fees).
  const cl = token.cardLabels ?? {};
  const cardLabel = (k: "volume24h" | "swapFees24h" | "protocolFees24h") => cl[k]?.[locale] ?? t(`cards.${k}`);
  // No coverage when "revenue" is really another series (ASTER: buybacks, which can exceed the fees DefiLlama counts).
  const coverage24h = !token.sources.revenueSeries && m.swapFees24h.value > 0 ? (m.protocolFees24h.value / m.swapFees24h.value) * 100 : null;

  const supplyBalance = supplyBalanceFor(token, data);
  const net30 = supplyBalance?.windows.find((w) => w.key === "30d") ?? null;
  const gasMeter = data.ethDaily && data.ethState ? buildGasMeter(data.ethDaily, data.ethState.gasNow, data.market.price) : null;

  // Buyback-trust tokens (JUP): the daily action is the buyback, burns are rare. The burn cards
  // become: last day bought back (DefiLlama USD, in tokens at that day's price), total burned and
  // the trust's balance.
  const trustMode = token.burn.indexer === "spl-buyback-trust";
  const dayPrice = new Map(data.prices.map((p) => [p.date, p.price]));
  const lastBuy = trustMode ? data.protocol.filter((r) => r.buybacks != null && r.buybacks > 0).at(-1) : undefined;
  const trustNow = data.jupState ? data.jupState.snapshots[Object.keys(data.jupState.snapshots).sort().at(-1)!] : undefined;

  const revenue = buildRevenue(data.protocol, data.protocol.at(-1)?.date ?? day);
  // Tokens that are not burned (a reserve) bring their own wording for the burn cards.
  const w = (key: WordingKey, fallback: string, vars: Record<string, string | number> = {}) => {
    const text = token.wording?.[key]?.[locale];
    return text ? Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text) : fallback;
  };
  const sbLabels = token.supplyBalanceText?.labels
    ? Object.fromEntries(Object.entries(token.supplyBalanceText.labels).map(([k, v]) => [k, v[locale]]))
    : undefined;

  // JUP: the Litterbox Trust's balance replaces "buybacks vs unlocks" as the main box.
  const trustSeries = trustMode && data.trustDaily && data.jupState ? buildTrustSeries(data.trustDaily, data.jupState) : null;
  const trustBox =
    trustSeries && trustNow && token.burn.indexer === "spl-buyback-trust" ? (
      <TrustChart
        series={trustSeries}
        now={trustNow.trust}
        circulating={trustNow.circulating ?? null}
        burned={token.burn.initialSupply - trustNow.supply}
        initialSupply={token.burn.initialSupply}
        price={data.market.price}
        symbol={symbol}
        logo={token.logo}
      />
    ) : null;

  const supplyBox = trustBox ?? (
    s.supplyBalance && supplyBalance ? (
      <SupplyBalanceChart
        data={supplyBalance.data}
        windows={supplyBalance.windows}
        symbol={symbol}
        subtitle={token.supplyBalanceText?.subtitle[locale]}
        note={token.supplyBalanceText?.note[locale]}
        labels={sbLabels}
        featured={!!token.supplyFirst}
        pending={
          data.jupState && token.burn.indexer === "spl-buyback-trust" ? (
            <TrustStatus state={data.jupState} initialSupply={token.burn.initialSupply} price={data.market.price} symbol={symbol} locale={locale} />
          ) : data.skyState && token.burn.indexer === "erc20-treasury-buyback" ? (
            <BuybackStatus state={data.skyState} price={data.market.price} symbol={symbol} locale={locale} />
          ) : data.asterState && token.burn.indexer === "bep20-burn-address" ? (
            <BurnStatus state={data.asterState} maxSupply={token.burn.maxSupply} price={data.market.price} symbol={symbol} locale={locale} />
          ) : undefined
        }
      >
        {issuesAndBurns(token) ? <SupplyCompare rows={buildSupplyCompare()} current={token.id} locale={locale} /> : null}
      </SupplyBalanceChart>
    ) : null);

  const milestones = token.milestones.map((ms) => ({ date: ms.date, label: ms.label[locale] }));

  return (
    <>
      {/* Selects the page's color theme (see `[data-theme]` in globals.css). */}
      <div data-theme={token.theme} hidden />
      <Header tokenId={token.id} meta={meta} />
      {meta.mock ? <MockBanner /> : null}

      <div className="mx-auto flex max-w-[1440px] gap-8 overflow-x-clip px-4 pt-6 sm:px-6">
      <Sidebar token={token} />
      <div className="min-w-0 flex-1">
      <main>
        <AdSlot position="top" />
        <Hero token={token} market={m} />

        {/* Issuance vs burn is the main box of these tokens: first, before every other figure. */}
        {token.supplyFirst && supplyBox ? <div className="mb-7">{supplyBox}</div> : null}
        {token.buybackBox ? (
          <div className="mb-7">
            <BuybackBox data={data} symbol={symbol} note={token.buybackBox.note[locale]} locale={locale} />
          </div>
        ) : null}

        {/* Row 1: burn cards (blaze accent) */}
        <section id="overview" aria-labelledby="burn-cards-title" className="scroll-mt-32">
          <h2 id="burn-cards-title" className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">
            {w("burnGroup", t("cards.burnGroup", { symbol }), { symbol })}
          </h2>
          <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${trustMode ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
            {trustMode ? (
              lastBuy?.buybacks ? (
                <StatCard
                  variant="blaze"
                  locale={locale}
                  icon={HandCoins}
                  accent="violet"
                  label={t("cards.lastBuyback")}
                  value={dayPrice.get(lastBuy.date) ? lastBuy.buybacks / (dayPrice.get(lastBuy.date) as number) : 0}
                  format={{ kind: "compact" }}
                  unit={symbol}
                  unitLogo={token.logo}
                  lines={[
                    t("cards.approxUsdSpent", { value: usd(lastBuy.buybacks) }),
                    t("cards.dayOf", { date: formatDay(lastBuy.date, locale, "medium") }),
                  ]}
                />
              ) : null
            ) : (
            <StatCard
              variant="blaze"
              locale={locale}
              icon={Flame}
              accent="violet"
              label={w("lastDay", t("cards.lastDay"))}
              value={lastDay.amount}
              format={{ kind: "compact" }}
              unit={symbol}
              unitLogo={token.logo}
              lines={[
                lastDay.usd !== null ? t("cards.approxUsdAtClose", { value: usd(lastDay.usd) }) : null,
                t("cards.dayOf", { date: formatDay(lastDay.date, locale, "medium") }),
              ].filter(Boolean)}
              change={changeProps(lastDay.change)}
            />
            )}
            {trustMode ? null : (
            <StatCard
              variant="blaze"
              locale={locale}
              icon={CalendarDays}
              accent="magenta"
              label={
                measuredFromLabel
                  ? w("sinceMeasured", t("cards.sinceMeasured", { date: measuredFromLabel }), { date: measuredFromLabel })
                  : w("ytd", t("cards.ytd", { year: ytd.year }), { year: ytd.year })
              }
              value={ytd.amount}
              format={{ kind: "compact" }}
              unit={symbol}
              unitLogo={token.logo}
              lines={[
                ytd.usd !== null ? t("cards.approxUsdNow", { value: usd(ytd.usd) }) : null,
                measuredFromLabel ? t("cards.measuredFromLine", { date: measuredFromLabel }) : t("cards.sinceJan1"),
              ].filter(Boolean)}
            />
            )}
            <StatCard
              variant="blaze"
              locale={locale}
              icon={Sigma}
              accent="pink"
              label={w("total", t("cards.total"))}
              value={total.amount}
              format={{ kind: "compact" }}
              unit={symbol}
              unitLogo={token.logo}
              lines={[
                breakdown,
                total.usd !== null ? t("cards.approxUsdNow", { value: usd(total.usd) }) : null,
              ].filter(Boolean)}
            />
            {trustMode && trustNow ? (
              <StatCard
                variant="blaze"
                locale={locale}
                icon={Vault}
                accent="magenta"
                label={t("cards.inTrust")}
                value={trustNow.trust}
                format={{ kind: "compact" }}
                unit={symbol}
                unitLogo={token.logo}
                lines={[
                  t("cards.approxUsdNow", { value: usd(trustNow.trust * data.market.price) }),
                  t("cards.readOn", { date: formatDay(trustNow.at.slice(0, 10), locale, "medium") }),
                ]}
              />
            ) : null}
            {!s.projection && net30 ? (
              // Mint/burn tokens: the net change replaces a gross-burn projection.
              <StatCard
                variant="blaze"
                locale={locale}
                icon={Scale}
                accent="violet"
                label={t("cards.net30d")}
                value={Math.abs(net30.net * net30.days)}
                format={{ kind: "compact" }}
                unit={symbol}
                unitLogo={token.logo}
                lines={[
                  t(net30.net > 0 ? "cards.net30dUp" : "cards.net30dDown"),
                  t("cards.net30dSplit", {
                    issued: formatCompact(net30.issuance * net30.days, locale),
                    burned: formatCompact(net30.burn * net30.days, locale),
                  }),
                ]}
              />
            ) : !s.projection ? null : (
            <StatCard
              variant="blaze"
              locale={locale}
              icon={TrendingUp}
              accent="violet"
              label={t("cards.projection")}
              value={projection.amount}
              format={{ kind: "compact" }}
              unit={symbol}
              unitLogo={token.logo}
              lines={[
                projection.usd !== null ? t("cards.approxUsdNow", { value: usd(projection.usd) }) : null,
                projection.pctOfCirculating !== null
                  ? t("cards.ofCirculating", { pct: formatPct(projection.pctOfCirculating, locale, 2) })
                  : null,
                projection.windowDays < 30 ? t("cards.basedOnDays", { days: projection.windowDays }) : t("cards.basedOn30d"),
              ].filter(Boolean)}
              change={changeProps(projection.change)}
              gauge={projection.pctOfCirculating !== null ? { id: "projection", pct: projection.pctOfCirculating } : undefined}
            />
            )}
          </div>
        </section>

        {/* Row 2: protocol & market cards (neutral) */}
        <section id="market" aria-labelledby="market-cards-title" className="mt-7 scroll-mt-32">
          <h2 id="market-cards-title" className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">
            {t("cards.marketGroup")}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              variant="neutral"
              locale={locale}
              icon={ArrowLeftRight}
              accent="cyan"
              label={cardLabel("volume24h")}
              value={m.volume24h.value}
              format={{ kind: "usdCompact" }}
              change={changeProps(m.volume24h.change)}
            />
            <StatCard
              variant="neutral"
              locale={locale}
              icon={Coins}
              accent="indigo"
              label={cardLabel("swapFees24h")}
              value={m.swapFees24h.value}
              format={{ kind: "usdCompact" }}
              change={changeProps(m.swapFees24h.change)}
            />
            <StatCard
              variant="neutral"
              locale={locale}
              icon={Landmark}
              accent="lime"
              label={cardLabel("protocolFees24h")}
              value={m.protocolFees24h.value}
              format={{ kind: "usdCompact" }}
              lines={
                coverage24h !== null
                  ? [
                      cl.coverage
                        ? cl.coverage[locale].replace("{value}", formatPct(coverage24h, locale, 2))
                        : t("cards.coverage", { value: formatPct(coverage24h, locale, 2) }),
                    ]
                  : []
              }
              change={changeProps(m.protocolFees24h.change)}
              gauge={coverage24h !== null ? { id: "coverage", pct: coverage24h } : undefined}
            />
            <StatCard
              variant="neutral"
              locale={locale}
              icon={ChartPie}
              accent="cyan"
              label={t("cards.marketCap")}
              value={m.marketCap.value}
              format={{ kind: "usdCompact" }}
              lines={[t("cards.circulating", { value: `${compact(m.circulatingSupply)} ${symbol}` })]}
              change={changeProps(m.marketCap.change)}
            />
          </div>
        </section>

        <div className="mt-6 space-y-4 sm:space-y-5">
          {s.gasMeter && gasMeter ? <GasMeter data={gasMeter} locale={locale} /> : null}

          {s.burnHistory ? (
            <BurnHistoryChart
              data={buildBurnHistory(data.burns, data.prices, day, milestones)}
              symbol={symbol}
              mechanism={token.mechanism[locale]}
              subtitle={token.burnHistorySubtitle?.[locale]}
              title={token.wording?.historyTitle?.[locale]}
            />
          ) : null}

          {data.burnSources ? (
            <BurnSources data={data.burnSources} lastDay={day} symbol={symbol} price={data.market.price} locale={locale} />
          ) : null}

          {s.supplyTarget && data.bnbState && token.burn.indexer === "bsc-burn-address" ? (
            <SupplyTarget
              state={data.bnbState}
              initialSupply={token.burn.initialSupply}
              targetSupply={token.burn.targetSupply}
              symbol={symbol}
              locale={locale}
            />
          ) : null}

          {!token.supplyFirst ? supplyBox : null}

          {s.burnByChain || s.projection ? (
            <div className={`grid gap-4 sm:gap-5 ${s.burnByChain && s.projection ? "lg:grid-cols-2" : ""}`}>
              {s.burnByChain ? <BurnByChainChart data={buildBurnByChain(data.burns, day)} symbol={symbol} /> : null}
              {s.projection ? (
                <ProjectionChart data={buildProjection(data.burns, day, projection.windowDays, measuredFrom)} projection={projection} symbol={symbol} logo={token.logo} />
              ) : null}
            </div>
          ) : null}

          {s.unlocks && data.unlocks && token.unlocks ? (
            <UnlocksChart data={data.unlocks} symbol={symbol} label={token.unlocks.label[locale]} logo={token.logo} />
          ) : null}

          {s.buybacks ? (
            <ProtocolFeeTrendChart
              data={buildProtocolFeeTrend(data.protocol, data.protocol.at(-1)?.date ?? day, "buybacks")}
              symbol={symbol}
              variant="buybacks"
              note={token.buybacksNote?.[locale]}
            />
          ) : null}

          {revenue ? <RevenueChart data={revenue} note={token.revenueNote?.[locale]} /> : null}

          <AdSlot position="mid" />

          {s.tvlVolume ? <TvlVolumeChart data={buildTvlVolume(data.protocol, day)} /> : null}

          {s.feesCoverage || s.protocolFeeTrend ? (
            <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
              {s.feesCoverage ? (
                <FeesCoverageChart data={buildFees(data.protocol, day)} coverage30d={kpis.coverage30d} />
              ) : null}
              {s.protocolFeeTrend ? (
                <ProtocolFeeTrendChart data={buildProtocolFeeTrend(data.protocol, day)} symbol={symbol} />
              ) : null}
            </div>
          ) : null}

          {s.volumeByChain ? <VolumeByChainChart data={buildVolumeByChain(data.chains, day)} /> : null}
        </div>
      </main>
      <Footer symbol={symbol} tokenId={token.id} />
      </div>
      </div>
    </>
  );
}
