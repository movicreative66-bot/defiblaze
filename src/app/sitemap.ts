import type { MetadataRoute } from "next";
import { locales } from "@/i18n/routing";
import { SITE_URL, localePath } from "@/lib/site";
import { enabledTokens } from "@/tokens";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", ...enabledTokens().map((t) => t.id), "compare", "privacy", "terms"];
  const path = (locale: (typeof locales)[number], page: string) => (page ? localePath(locale, page) : localePath(locale));
  return pages.flatMap((page) =>
    locales.map((locale) => ({
      url: `${SITE_URL}${path(locale, page)}`,
      changeFrequency: page === "privacy" || page === "terms" ? ("yearly" as const) : ("hourly" as const),
      priority: page === "privacy" || page === "terms" ? 0.2 : 1,
      alternates: {
        languages: Object.fromEntries(locales.map((l) => [l, `${SITE_URL}${path(l, page)}`])),
      },
    })),
  );
}
