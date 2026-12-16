import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompareCumulative, CompareRotator } from "@/components/compare/CompareView";
import { DeflationRanking } from "@/components/compare/DeflationRanking";
import { PendingUnlocks } from "@/components/compare/PendingUnlocks";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import type { AppLocale } from "@/i18n/routing";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { datasetLd, pageMetadata } from "@/lib/seo";
import { localePath } from "@/lib/site";
import { buildCompareSeries, buildDeflationRanking, buildPendingUnlocks, buildSupplyCompareAll } from "@/lib/supply-compare";

export async function generateMetadata({ params }: PageProps<"/[locale]/compare">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "comparePage" });
  return pageMetadata({ locale: locale as AppLocale, segments: ["compare"], title: t("metaTitle"), description: t("metaDescription") });
}

/** Every coin on the site side by side: issuance against burn, or unlocks against burns and buybacks. */
export default async function ComparePage({ params }: PageProps<"/[locale]/compare">) {
  const { locale: l } = await params;
  const locale = l as AppLocale;
  const t = await getTranslations("comparePage");

  const rowsByWindow = {
    "7d": buildSupplyCompareAll("7d"),
    "30d": buildSupplyCompareAll("30d"),
    "90d": buildSupplyCompareAll("90d"),
    "1y": buildSupplyCompareAll("1y"),
  };
  const series = buildCompareSeries();

  const tSeo = await getTranslations("seo");

  return (
    <>
      <PageJsonLd
        locale={locale}
        trail={[{ name: tSeo("crumb.compare"), segments: ["compare"] }]}
        extra={[
          datasetLd({
            locale,
            path: localePath(locale, "compare"),
            name: t("metaTitle").replace(/\s*\|\s*DefiBlaze\s*$/, ""),
            description: `${t("metaDescription")} ${tSeo("datasetNote")}`,
          }),
        ]}
      />
      <Header />
      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-10 sm:px-6">
        <section>
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-blaze-2">{t("eyebrow")}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[44px] sm:leading-[1.1]">{t("title")}</h1>
          <p className="mt-3 max-w-[720px] text-[15px] leading-relaxed text-muted">{t("intro")}</p>
        </section>

        <DeflationRanking ranking={buildDeflationRanking()} locale={locale} />

        <CompareRotator rowsByWindow={rowsByWindow} />

        <CompareCumulative series={series} />

        <PendingUnlocks rows={buildPendingUnlocks()} locale={locale} />

        <section className="panel p-5 text-[13px] leading-relaxed text-muted sm:p-6">
          <h2 className="text-[15px] font-semibold text-text">{t("howTitle")}</h2>
          <p className="mt-2">{t("how1")}</p>
          <p className="mt-2">{t("how2")}</p>
          <p className="mt-2">{t("how3")}</p>
        </section>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}
