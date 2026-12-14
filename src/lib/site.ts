import { locales, type AppLocale } from "../i18n/routing";

/** Public site origin, used for canonical URLs, hreflang, sitemap and Open Graph. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

/**
 * Google AdSense publisher ID (public: it appears in every page that shows ads). Used now only for
 * site verification (meta tag + public/ads.txt); ads stay off until ADS_ENABLED.
 */
export const ADSENSE_CLIENT = "ca-pub-4987826795827250";

/** Ads stay off unless NEXT_PUBLIC_ADS_ENABLED is exactly "true" (SPEC §8). */
export const ADS_ENABLED = process.env.NEXT_PUBLIC_ADS_ENABLED === "true";

/** Path with trailing slash, matching `trailingSlash: true` in next.config.ts. */
export function localePath(locale: AppLocale, ...segments: string[]): string {
  return `/${[locale, ...segments].join("/")}/`;
}

export function alternateLanguages(...segments: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of locales) out[l] = localePath(l, ...segments);
  out["x-default"] = localePath("en", ...segments);
  return out;
}

/** Public contact address (forwarded by Cloudflare Email Routing). */
export const CONTACT_EMAIL = "contacto@defiblaze.online";

/** Public source repository. */
export const REPO_URL = "https://github.com/movicreative66-bot/defiblaze";
