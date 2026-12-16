import type { Metadata } from "next";
import { locales, type AppLocale } from "../i18n/routing";
import { CONTACT_EMAIL, REPO_URL, SITE_URL, alternateLanguages, localePath } from "./site";

export const SITE_NAME = "DefiBlaze";

/** Open Graph locale codes. The Spanish texts use Rioplatense voseo, so es_AR is the honest tag. */
const OG_LOCALE: Record<AppLocale, string> = { es: "es_AR", en: "en_US" };

/** Absolute URL of a site path (canonical links inside JSON-LD must be absolute). */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}

/**
 * Metadata shared by every indexable page: title, description, canonical, hreflang (es, en and
 * x-default), Open Graph and Twitter card. A page that sets `openGraph` does not inherit a parent
 * segment's `opengraph-image`, so the image is named here: the site-wide one by default, or the
 * page's own (`imageSegments`, e.g. a token page with its own opengraph-image file).
 */
export function pageMetadata({
  locale,
  segments = [],
  title,
  description,
  type = "website",
  imageSegments = [],
}: {
  locale: AppLocale;
  segments?: string[];
  title: string;
  description?: string;
  type?: "website" | "article";
  imageSegments?: string[];
}): Metadata {
  const url = localePath(locale, ...segments);
  const image = { url: `${localePath(locale, ...imageSegments)}opengraph-image`, width: 1200, height: 630, alt: title, type: "image/png" };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: alternateLanguages(...segments) },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: OG_LOCALE[locale],
      alternateLocale: locales.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
      type,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

// ---------------------------------------------------------------------------------------------
// JSON-LD (schema.org). Only facts the site already shows: no ratings, prices or invented fields.

type Ld = Record<string, unknown>;

const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;

/** The publisher: DefiBlaze itself. */
export function organizationLd(description: string): Ld {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: absoluteUrl("/icon.svg"),
    description,
    email: CONTACT_EMAIL,
    sameAs: [REPO_URL],
  };
}

/** The site, in the page's language. No SearchAction: the site has no search results URL. */
export function websiteLd(locale: AppLocale, description: string): Ld {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    url: absoluteUrl(localePath(locale)),
    description,
    inLanguage: locale,
    publisher: { "@id": ORG_ID },
  };
}

/** Breadcrumb trail; the last item is the current page. */
export function breadcrumbLd(items: { name: string; path: string }[]): Ld {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/**
 * A data page described as a Dataset (Google Dataset Search). `dateModified` must be the time the
 * data was last refreshed, read from the data files; leave it out when it is not known.
 */
export function datasetLd({
  locale,
  path,
  name,
  description,
  keywords,
  variables,
  dateModified,
}: {
  locale: AppLocale;
  path: string;
  name: string;
  description: string;
  keywords?: string[];
  variables?: string[];
  dateModified?: string | null;
}): Ld {
  return {
    "@type": "Dataset",
    name,
    description,
    url: absoluteUrl(path),
    inLanguage: locale,
    isAccessibleForFree: true,
    creator: { "@id": ORG_ID },
    publisher: { "@id": ORG_ID },
    ...(keywords?.length ? { keywords } : {}),
    ...(variables?.length ? { variableMeasured: variables } : {}),
    ...(dateModified ? { dateModified } : {}),
  };
}

/** One `<script type="application/ld+json">` payload with every node in a @graph. */
export function ldJson(...nodes: Ld[]): string {
  // "<" is escaped so no string inside the data can close the script tag (Next.js JSON-LD guide).
  return JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(/</g, "\\u003c");
}
