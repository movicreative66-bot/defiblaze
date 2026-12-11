import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal/LegalPage";
import type { AppLocale } from "@/i18n/routing";
import { alternateLanguages, localePath } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  const tm = await getTranslations({ locale, namespace: "meta" });
  return {
    title: tm("legalTitle", { page: t("privacy.title") }),
    alternates: { canonical: localePath(locale as AppLocale, "privacy"), languages: alternateLanguages("privacy") },
  };
}

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
