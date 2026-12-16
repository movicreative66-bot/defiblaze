import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { breadcrumbLd, ldJson, organizationLd, websiteLd } from "@/lib/seo";
import { localePath } from "@/lib/site";

type Ld = Record<string, unknown>;

/** Structured data for search engines (schema.org JSON-LD). Renders nothing visible. */
export function JsonLd({ nodes }: { nodes: Ld[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(...nodes) }} />;
}

/**
 * Breadcrumb JSON-LD for an inner page: Home › … › current page. `trail` lists the pages after
 * Home, each with its name and the path segments after the locale.
 */
export async function PageJsonLd({
  locale,
  trail,
  extra = [],
}: {
  locale: AppLocale;
  trail: { name: string; segments: string[] }[];
  extra?: Ld[];
}) {
  const t = await getTranslations({ locale, namespace: "seo" });
  const items = [{ name: t("breadcrumbHome"), path: localePath(locale) }, ...trail.map((p) => ({ name: p.name, path: localePath(locale, ...p.segments) }))];
  // The publisher node goes on every page so the Dataset's creator reference resolves.
  return <JsonLd nodes={[breadcrumbLd(items), ...extra, organizationLd(t("orgDescription"))]} />;
}

/** Home page JSON-LD: the site and its publisher. */
export async function HomeJsonLd({ locale, extra = [] }: { locale: AppLocale; extra?: Ld[] }) {
  const t = await getTranslations({ locale, namespace: "seo" });
  return <JsonLd nodes={[websiteLd(locale, t("siteDescription")), organizationLd(t("orgDescription")), ...extra]} />;
}
