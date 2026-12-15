import { getLocale, getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatPct } from "@/lib/format";
import { BASES, STOCK_BASES, type CryptoOpportunities, type StockOpportunities } from "@/lib/opportunities";
import { cryptoSlugs, stockSlugs } from "@/lib/radar-pages";
import { localePath } from "@/lib/site";
import { TOKENS } from "@/tokens";
import { missingReason } from "./OpportunityCard";
import { RadarSearch, type SearchEntry } from "./RadarSearch";
import { stockMissingReason } from "./StockCard";
import { tokenColor } from "./tokenColor";

/**
 * Server half of the radar search: every analyzed token and stock (and the ones left out, with the
 * reason), with texts translated and numbers formatted here so the client only filters.
 */
export async function RadarSearchSection({
  crypto,
  stocks,
  hero = false,
}: {
  crypto: CryptoOpportunities | null;
  stocks: StockOpportunities | null;
  hero?: boolean;
}) {
  const t = await getTranslations("opportunities");
  const locale = await getLocale();
  const entries: SearchEntry[] = [];

  for (const item of crypto?.items ?? []) {
    const site = item.siteId ? TOKENS.find((tk) => tk.id === item.siteId) : undefined;
    const missing = BASES.filter((b) => !item.bases[b]);
    const notes: string[] = [];
    if (item.netSupplyYear != null && item.netSupplyYear < 0)
      notes.push(t("netSupplyDown", { value: formatPct(Math.abs(item.netSupplyYear) * 100, locale, 1) }));
    if (item.vestingDone) notes.push(t("vestingDone"));
    entries.push({
      key: `c-${item.id}`,
      href: localePath(locale as AppLocale, "radar", "token", cryptoSlugs().get(item.id) ?? ""),
      market: "crypto",
      symbol: item.symbol,
      name: item.name,
      detail: `${t("markets.crypto")} · ${item.sector}`,
      logo: (site ? site.logo : item.logo) ?? null,
      color: site?.brandColor ?? tokenColor(item.id),
      status: item.status,
      bases: BASES.map((b) => ({ label: t(`bases.${b}.short`), on: item.bases[b] })),
      reasons: await Promise.all(missing.map((b) => missingReason(item, b))),
      notes,
      excluded: null,
    });
  }
  for (const ex of crypto?.excluded ?? []) {
    entries.push({
      key: `cx-${ex.id}`,
      href: null,
      market: "crypto",
      symbol: ex.symbol,
      name: ex.name,
      detail: t("markets.crypto"),
      logo: null,
      color: tokenColor(ex.id),
      status: null,
      bases: [],
      reasons: [],
      notes: [],
      excluded: ex.reasons.map((r) => t(`excludedReason.${r}`)).join(", "),
    });
  }
  for (const item of stocks?.items ?? []) {
    const missing = STOCK_BASES.filter((b) => !item.bases[b]);
    entries.push({
      key: `s-${item.id}`,
      href: localePath(locale as AppLocale, "radar", "stock", stockSlugs().get(item.id) ?? ""),
      market: "stocks",
      symbol: item.id,
      name: item.name,
      detail: `${t("search.stock")} · ${t(`stocks.sector.${item.sector}`)}`,
      logo: item.logo,
      color: tokenColor(item.id),
      status: item.status,
      bases: STOCK_BASES.map((b) => ({ label: t(`stockBases.${b}.short`), on: item.bases[b] })),
      reasons: await Promise.all(missing.map((b) => stockMissingReason(item, b))),
      notes: [],
      excluded: null,
    });
  }
  for (const ex of stocks?.excluded ?? []) {
    entries.push({
      key: `sx-${ex.id}`,
      href: null,
      market: "stocks",
      symbol: ex.id,
      name: ex.name,
      detail: t("search.stock"),
      logo: null,
      color: tokenColor(ex.id),
      status: null,
      bases: [],
      reasons: [],
      notes: [],
      excluded: ex.reasons.map((r) => t(`stocks.excludedReason.${r}`)).join(", "),
    });
  }

  return <RadarSearch entries={entries} hero={hero} />;
}
