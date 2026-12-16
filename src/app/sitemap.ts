import type { MetadataRoute } from "next";
import { locales } from "@/i18n/routing";
import { loadRadarCrypto, loadRadarStocks } from "@/lib/radar-pages";
import { SITE_URL, alternateLanguages, localePath } from "@/lib/site";
import { enabledTokens } from "@/tokens";

export const dynamic = "force-static";

/** Build time: the robot rebuilds the site whenever it commits new data. */
const BUILT_AT = new Date();

/** hreflang alternates of one page, x-default included (same as the pages' own alternates). */
function languages(segments: string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(alternateLanguages(...segments)).map(([l, p]) => [l, `${SITE_URL}${p}`]));
}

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
      lastModified: BUILT_AT,
      changeFrequency: "daily" as const,
      priority: 0.6,
      alternates: { languages: languages(segments) },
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
      // Data pages are rebuilt with fresh data on every deploy; the static ones carry no date.
      ...(isStatic(page) ? {} : { lastModified: BUILT_AT }),
      changeFrequency: isStatic(page) ? ("yearly" as const) : ("hourly" as const),
      priority: page === "privacy" || page === "terms" ? 0.2 : isStatic(page) ? 0.5 : 1,
      alternates: { languages: languages(page ? [page] : []) },
    })),
  );
}
