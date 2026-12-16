import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { VALUATION_STYLE, formatPrice } from "@/components/opportunities/OpportunityCard";
import { RadarAssetView, type AssetView } from "@/components/opportunities/RadarAssetView";
import { tokenColor } from "@/components/opportunities/tokenColor";
import type { AppLocale } from "@/i18n/routing";
import { formatDay, formatNumber, formatPct, formatUsdCompact } from "@/lib/format";
import { STOCK_BASES, STOCK_RULES, type StockItem } from "@/lib/opportunities";
import { historyStats, loadRadarStocks, peersOf } from "@/lib/radar-pages";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadRadarStocks().assets.map((a) => ({ slug: a.slug }));
}

function findAsset(slug: string) {
  const data = loadRadarStocks();
  const asset = data.assets.find((a) => a.slug === slug);
  return asset ? { data, asset } : null;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/radar/stock/[slug]">): Promise<Metadata> {
  const { locale: l, slug } = await params;
  const locale = l as AppLocale;
  const found = findAsset(slug);
  if (!found) return {};
  const { item, lastSeen } = found.asset;
  const t = await getTranslations({ locale, namespace: "opportunities" });
  const count = STOCK_BASES.filter((b) => item.bases[b]).length;
  const detail = [
    item.pe !== null ? `${t("asset.metric.pe")}: ${formatNumber(item.pe, locale, 1)}` : null,
    `${t("asset.metric.shareholderYield")}: ${formatPct(item.shareholderYield * 100, locale, 1)}`,
    `${t("asset.metric.netMargin")}: ${formatPct(item.netMargin * 100, locale, 0)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return pageMetadata({
    locale,
    segments: ["radar", "stock", slug],
    title: t("asset.metaTitle", { symbol: item.id, name: item.name }),
    description: t("asset.metaDescription", {
      symbol: item.id,
      count,
      status: t(`status.${item.status}`),
      detail: `${detail}.`,
      date: formatDay(lastSeen, locale, "long"),
    }),
  });
}

/** Radar page of one stock (tokenized price, SEC fundamentals): four bases, numbers, peers, history. */
export default async function RadarStockPage({ params }: PageProps<"/[locale]/radar/stock/[slug]">) {
  const { locale: l, slug } = await params;
  const locale = l as AppLocale;
  const found = findAsset(slug);
  if (!found) notFound();
  const { data, asset } = found;
  const item: StockItem = asset.item;
  const t = await getTranslations("opportunities");
  const pct = (v: number, d = 0) => formatPct(v * 100, locale, d);
  const num = (v: number | null) => (v === null ? "—" : formatNumber(v, locale, 1));
  const usd = (v: number) => formatUsdCompact(v, locale);
  const count = STOCK_BASES.filter((b) => item.bases[b]).length;
  const slugById = new Map(data.assets.map((a) => [a.item.id, a.slug]));
  const sector = t(`stocks.sector.${item.sector}`);

  const detail: Record<(typeof STOCK_BASES)[number], string> = {
    profit: t("asset.value.profit", { ni: usd(item.netIncome), fcf: usd(item.freeCashFlow) }),
    shareholder: t("asset.value.shareholder", {
      value: pct(item.shareholderYield, 1),
      min: pct(STOCK_RULES.minShareholderYield),
      shares: item.sharesChange1y === null ? "—" : formatPct(item.sharesChange1y * 100, locale, 1, true),
    }),
    debt:
      item.netDebt <= 0
        ? t("asset.value.debtCash")
        : item.netDebtEbitda === null
          ? t("asset.value.debtNoEbitda", { value: usd(item.netDebt) })
          : t("asset.value.debt", { value: `${num(item.netDebtEbitda)}x`, max: STOCK_RULES.maxNetDebtEbitda }),
    cheap:
      item.pe === null
        ? t("asset.value.stockCheapNoProfit")
        : t("asset.value.stockCheap", { pe: num(item.pe), score: formatNumber(item.valuationScore ?? 0, locale, 0), max: STOCK_RULES.maxCheapPe }),
  };

  const peers = peersOf(item, asset.current ? data.today : [item, ...data.today.filter((p) => p.id !== item.id)], (p) => p.sector === item.sector);
  const stats = historyStats(data.history, item.id);

  const view: AssetView = {
    market: "stocks",
    symbol: item.id,
    name: item.name,
    sector,
    logo: item.logo,
    color: tokenColor(item.id),
    price: formatPrice(item.price, locale),
    priceNote: t("asset.metric.priceToken", { symbol: item.token.symbol, issuer: item.token.issuer }),
    change24hPct: item.change24hPct,
    change24hText: item.change24hPct !== null ? `${item.change24hPct >= 0 ? "▲" : "▼"} ${formatPct(Math.abs(item.change24hPct), locale, 2)}` : null,
    spark: item.spark,
    status: item.status,
    statusLabel: t(`status.${item.status}`),
    valuation: item.valuation ? { label: t(`valuation.${item.valuation}`), cls: VALUATION_STYLE[item.valuation] } : null,
    lead: t("asset.lead", { name: item.name, count, status: t(`status.${item.status}`) }),
    updated: t("asset.updated", { date: formatDay(asset.lastSeen, locale, "long") }),
    out: asset.current
      ? null
      : { title: t("asset.outTitle", { date: formatDay(asset.lastSeen, locale, "long") }), note: t("asset.outNote", { date: formatDay(asset.lastSeen, locale, "long") }) },
    bases: STOCK_BASES.map((b) => ({ title: t(`stockBases.${b}.title`), on: item.bases[b], detail: detail[b] })),
    notes: [],
    metrics: [
      { label: t("asset.metric.marketCap"), value: usd(item.marketCap) },
      { label: t("asset.metric.sRevenue"), value: usd(item.revenue) },
      { label: t("asset.metric.growth"), value: item.revenueGrowth === null ? "—" : formatPct(item.revenueGrowth * 100, locale, 0, true) },
      { label: t("asset.metric.netMargin"), value: pct(item.netMargin) },
      { label: t("asset.metric.netIncome"), value: usd(item.netIncome) },
      { label: t("asset.metric.fcf"), value: usd(item.freeCashFlow) },
      { label: t("asset.metric.pe"), value: num(item.pe) },
      { label: t("asset.metric.evEbitda"), value: num(item.evEbitda) },
      { label: t("asset.metric.pFcf"), value: num(item.pFcf) },
      { label: t("asset.metric.shareholderYield"), value: pct(item.shareholderYield, 1) },
      { label: t("asset.metric.netDebt"), value: item.netDebt <= 0 ? t("stocks.netCash") : usd(item.netDebt) },
      { label: t("asset.metric.period"), value: formatDay(item.periodEnd, locale, "medium") },
    ],
    peers: {
      note: peers.bySector ? t("asset.peersSector", { sector }) : t("asset.peersNear"),
      columns: [t("asset.peersName"), t("asset.peersStatus"), t("asset.metric.pe"), t("asset.metric.evEbitda"), t("asset.metric.pFcf"), t("asset.peersScore")],
      rows: peers.rows.map((p) => ({
        label: p.id,
        href: slugById.has(p.id) ? `/radar/stock/${slugById.get(p.id)}` : null,
        current: p.id === item.id,
        status: p.status,
        statusLabel: t(`status.${p.status}`),
        values: [num(p.pe), num(p.evEbitda), num(p.pFcf), p.valuationScore === null ? "—" : formatNumber(p.valuationScore, locale, 0)],
      })),
    },
    history: {
      stats: [
        { label: t("asset.historyHot"), value: String(stats.hot) },
        { label: t("asset.historyNear"), value: String(stats.near) },
        { label: t("asset.historyTracked"), value: String(stats.days) },
        { label: t("asset.historyLast"), value: stats.lastListed ? formatDay(stats.lastListed, locale, "medium") : t("asset.never") },
      ],
      note: stats.since ? t("asset.historySince", { date: formatDay(stats.since, locale, "long") }) : null,
    },
    siteLink: null,
    disclaimer: t("disclaimer"),
  };

  return (
    <>
      <PageJsonLd
        locale={locale}
        trail={[
          { name: (await getTranslations({ locale, namespace: "seo" }))("crumb.radar"), segments: ["radar"] },
          { name: `${item.name} (${item.id})`, segments: ["radar", "stock", slug] },
        ]}
      />
      <Header />
      <RadarAssetView view={view} h1={t("asset.h1", { symbol: item.id })} />
      <Footer />
    </>
  );
}
