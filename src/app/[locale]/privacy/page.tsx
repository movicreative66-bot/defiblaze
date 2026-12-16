import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal/LegalPage";
import type { AppLocale } from "@/i18n/routing";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  const tm = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata({
    locale: locale as AppLocale,
    segments: ["privacy"],
    title: tm("legalTitle", { page: t("privacy.title") }),
    description: tm("privacyDescription"),
  });
}

export default async function PrivacyPage() {
  const locale = (await getLocale()) as AppLocale;
  const tSeo = await getTranslations("seo");
  return (
    <>
      <PageJsonLd locale={locale} trail={[{ name: tSeo("crumb.privacy"), segments: ["privacy"] }]} />
      <LegalPage kind="privacy" />
    </>
  );
}
