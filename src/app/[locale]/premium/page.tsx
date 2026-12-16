import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/info/InfoPage";
import { PremiumStatus } from "@/components/premium/PremiumStatus";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/premium">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "premiumPage" });
  // Only reached after paying; nothing here for search engines.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** Where NOWPayments sends the buyer after paying: waits for the confirmation and hands out the bot link. */
export default async function PremiumPage() {
  const t = await getTranslations("premiumPage");
  return (
    <InfoPage title={t("title")} lead={t("lead")}>
      <PremiumStatus />
    </InfoPage>
  );
}
