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
import { BASES, RULES, type CryptoItem } from "@/lib/opportunities";
import { historyStats, loadRadarCrypto, peersOf } from "@/lib/radar-pages";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo";
import { TOKENS } from "@/tokens";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadRadarCrypto().assets.map((a) => ({ slug: a.slug }));
}

function findAsset(slug: string) {
  const data = loadRadarCrypto();
  const asset = data.assets.find((a) => a.slug === slug);
  return asset ? { data, asset } : null;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/radar/token/[slug]">): Promise<Metadata> {
  const { locale: l, slug } = await params;
  const locale = l as AppLocale;
  const found = findAsset(slug);
  if (!found) return {};
  const { item, lastSeen } = found.asset;
  const t = await getTranslations({ locale, namespace: "opportunities" });
  const count = BASES.filter((b) => item.bases[b]).length;
  const detail = [
    `${t("asset.metric.revenue")}: ${formatUsdCompact(item.revenueAnnual, locale)}`,
    `${t("asset.metric.holderYield")}: ${formatPct(item.holderYield * 100, locale, 1)}`,
    item.mcRev !== null ? `${t("asset.metric.mcRev")}: ${formatNumber(item.mcRev, locale, 1)}x` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return pageMetadata({
    locale,
    segments: ["radar", "token", slug],
    title: t("asset.metaTitle", { symbol: item.symbol, name: item.name }),
    description: t("asset.metaDescription", {
      symbol: item.symbol,
      count,
      status: t(`status.${item.status}`),
      detail: `${detail}.`,
      date: formatDay(lastSeen, locale, "long"),
    }),
  });
}

/** Radar page of one token: its four bases, key numbers, sector peers and history. */
export default async function RadarTokenPage({ params }: PageProps<"/[locale]/radar/token/[slug]">) {
  const { locale: l, slug } = await params;
  const locale = l as AppLocale;
  const found = findAsset(slug);
  if (!found) notFound();
  const { data, asset } = found;
  const item: CryptoItem = asset.item;
  const t = await getTranslations("opportunities");
  const site = item.siteId ? TOKENS.find((tk) => tk.id === item.siteId) : undefined;
  const pct = (v: number, d = 0) => formatPct(v * 100, locale, d);
  const x = (v: number | null) => (v === null ? "—" : `${formatNumber(v, locale, 1)}x`);
  const count = BASES.filter((b) => item.bases[b]).length;
  const slugById = new Map(data.assets.map((a) => [a.item.id, a.slug]));

  const detail: Record<(typeof BASES)[number], string> = {
    revenue: t("asset.value.revenue", { value: formatUsdCompact(item.revenueAnnual, locale), min: formatUsdCompact(RULES.minRevenueAnnual, locale) }),
    burn: t("asset.value.burn", { value: pct(item.holderYield, 1), min: pct(RULES.minHolderYield) }),
    supply:
      item.circulatingRatio === null
        ? t("asset.value.supplyUnknown")
        : item.circulatingRatio < RULES.minCirculatingRatio && item.vestingDone
          ? t("asset.value.supplyVesting", { value: pct(item.circulatingRatio) })
          : item.circulatingRatio < RULES.minCirculatingRatio && item.netSupplyYear != null && item.netSupplyYear < 0
            ? t("asset.value.supplyNet", { value: pct(item.circulatingRatio), change: pct(Math.abs(item.netSupplyYear), 1) })
            : t("asset.value.supply", { value: pct(item.circulatingRatio), min: pct(RULES.minCirculatingRatio) }),
    cheap:
      item.mcRev === null
        ? t("asset.value.cheapUnknown")
        : t("asset.value.cheap", { value: x(item.mcRev), score: formatNumber(item.valuationScore ?? 0, locale, 0), max: RULES.maxCheapMcRev }),
  };
  const notes: string[] = [];
  if (item.netSupplyYear != null && item.netSupplyYear < 0) notes.push(t("netSupplyDown", { value: pct(Math.abs(item.netSupplyYear), 1) }));
  if (item.vestingDone) notes.push(t("vestingDone"));

  const peers = peersOf(item, asset.current ? data.today : [item, ...data.today.filter((p) => p.id !== item.id)], (p) => p.sector === item.sector);
  const stats = historyStats(data.history, item.id);

  const view: AssetView = {
    market: "crypto",
    symbol: item.symbol,
    name: item.name,
    sector: item.sector,
    logo: (site ? site.logo : item.logo) ?? null,
    color: site?.brandColor ?? tokenColor(item.id),
    price: formatPrice(item.price, locale),
    priceNote: null,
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
    bases: BASES.map((b) => ({ title: t(`bases.${b}.title`), on: item.bases[b], detail: detail[b] })),
    notes,
    metrics: [
      { label: t("asset.metric.marketCap"), value: formatUsdCompact(item.marketCap, locale) },
      { label: t("asset.metric.fdv"), value: item.fdv !== null ? formatUsdCompact(item.fdv, locale) : "—" },
      { label: t("asset.metric.revenue"), value: formatUsdCompact(item.revenueAnnual, locale) },
      { label: t("asset.metric.trend"), value: item.revenueTrend === null ? "—" : formatPct((item.revenueTrend - 1) * 100, locale, 0, true) },
      { label: t("asset.metric.holderYield"), value: pct(item.holderYield, 1) },
      { label: t("asset.metric.circulating"), value: item.circulatingRatio === null ? "—" : pct(item.circulatingRatio) },
      { label: t("asset.metric.mcRev"), value: x(item.mcRev) },
      { label: t("asset.metric.fdvRev"), value: x(item.fdvRev) },
    ],
    peers: {
      note: peers.bySector ? t("asset.peersSector", { sector: item.sector }) : t("asset.peersNear"),
      columns: [t("asset.peersName"), t("asset.peersStatus"), t("asset.metric.mcRev"), t("asset.metric.fdvRev"), t("asset.peersScore")],
      rows: peers.rows.map((p) => ({
        label: p.symbol,
        href: slugById.has(p.id) ? `/radar/token/${slugById.get(p.id)}` : null,
        current: p.id === item.id,
        status: p.status,
        statusLabel: t(`status.${p.status}`),
        values: [x(p.mcRev), x(p.fdvRev), p.valuationScore === null ? "—" : formatNumber(p.valuationScore, locale, 0)],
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
    siteLink: site ? { href: `/${site.id}`, label: t("asset.siteLink", { symbol: site.symbol }) } : null,
    disclaimer: t("disclaimer"),
  };

  return (
    <>
      <PageJsonLd
        locale={locale}
        trail={[
          { name: (await getTranslations({ locale, namespace: "seo" }))("crumb.radar"), segments: ["radar"] },
          { name: `${item.name} (${item.symbol})`, segments: ["radar", "token", slug] },
        ]}
      />
      <Header />
      <RadarAssetView view={view} h1={t("asset.h1", { symbol: item.symbol })} />
      <Footer />
    </>
  );
}
