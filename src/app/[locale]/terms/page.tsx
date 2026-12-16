import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal/LegalPage";
import type { AppLocale } from "@/i18n/routing";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  const tm = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata({
    locale: locale as AppLocale,
    segments: ["terms"],
    title: tm("legalTitle", { page: t("terms.title") }),
    description: tm("termsDescription"),
  });
}

export default async function TermsPage() {
  const locale = (await getLocale()) as AppLocale;
  const tSeo = await getTranslations("seo");
  return (
    <>
      <PageJsonLd locale={locale} trail={[{ name: tSeo("crumb.terms"), segments: ["terms"] }]} />
      <LegalPage kind="terms" />
    </>
  );
}
