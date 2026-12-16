import type { MetadataRoute } from "next";
import { locales } from "@/i18n/routing";
import { loadRadarCrypto, loadRadarStocks } from "@/lib/radar-pages";
import { SITE_URL, localePath } from "@/lib/site";
import { enabledTokens } from "@/tokens";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", ...enabledTokens().map((t) => t.id), "compare", "radar", "whales", "about", "contact", "privacy", "terms"];
  const isStatic = (page: string) => ["about", "contact", "privacy", "terms"].includes(page);
  const path = (locale: (typeof locales)[number], page: string) => (page ? localePath(locale, page) : localePath(locale));
  // Radar pages of every token and stock (each with its other-language twin).
  const assets = [
    ...loadRadarCrypto().assets.map((a) => ["radar", "token", a.slug]),
    ...loadRadarStocks().assets.map((a) => ["radar", "stock", a.slug]),
  ];
  const assetEntries = assets.flatMap((segments) =>
    locales.map((locale) => ({
      url: `${SITE_URL}${localePath(locale, ...segments)}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${SITE_URL}${localePath(l, ...segments)}`])) },
    })),
  );
  return [...pageEntries(pages, isStatic, path), ...assetEntries];
}

function pageEntries(
  pages: string[],
  isStatic: (page: string) => boolean,
  path: (locale: (typeof locales)[number], page: string) => string,
): MetadataRoute.Sitemap {
  return pages.flatMap((page) =>
    locales.map((locale) => ({
      url: `${SITE_URL}${path(locale, page)}`,
      changeFrequency: isStatic(page) ? ("yearly" as const) : ("hourly" as const),
      priority: page === "privacy" || page === "terms" ? 0.2 : isStatic(page) ? 0.5 : 1,
      alternates: {
        languages: Object.fromEntries(locales.map((l) => [l, `${SITE_URL}${path(l, page)}`])),
      },
    })),
  );
}
