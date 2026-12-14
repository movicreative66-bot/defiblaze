import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompareCumulative, CompareWindows } from "@/components/compare/CompareView";
import { DeflationRanking } from "@/components/compare/DeflationRanking";
import { PendingUnlocks } from "@/components/compare/PendingUnlocks";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { TokenBadge } from "@/components/ui/TokenBadge";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatPct, formatUsdCompact } from "@/lib/format";
import { alternateLanguages, localePath } from "@/lib/site";
import { buildCompareSeries, buildDeflationRanking, buildPendingUnlocks, buildSupplyCompare } from "@/lib/supply-compare";

export async function generateMetadata({ params }: PageProps<"/[locale]/compare">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "comparePage" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: { canonical: localePath(locale as AppLocale, "compare"), languages: alternateLanguages("compare") },
  };
}

/** Every token that issues and burns (ETH, SOL, CAKE), side by side. */
export default async function ComparePage({ params }: PageProps<"/[locale]/compare">) {
  const { locale: l } = await params;
  const locale = l as AppLocale;
  const t = await getTranslations("comparePage");

  const rowsByWindow = {
    "7d": buildSupplyCompare("7d"),
    "30d": buildSupplyCompare("30d"),
    "90d": buildSupplyCompare("90d"),
    "1y": buildSupplyCompare("1y"),
  };
  const cards = buildSupplyCompare();
  const series = buildCompareSeries();
  const signed = (v: number) => `${v >= 0 ? "+" : "−"}${formatPct(Math.abs(v), locale, 2)}`;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-10 sm:px-6">
        <section>
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-blaze-2">{t("eyebrow")}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[44px] sm:leading-[1.1]">{t("title")}</h1>
          <p className="mt-3 max-w-[720px] text-[15px] leading-relaxed text-muted">{t("intro")}</p>
        </section>

        <DeflationRanking ranking={buildDeflationRanking()} locale={locale} />

        <CompareWindows rowsByWindow={rowsByWindow} />

        <section aria-labelledby="compare-cards-title">
          <h2 id="compare-cards-title" className="sr-only">
            {t("cardsTitle")}
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {cards.map((r) => {
              const up = (r.annualPct ?? 0) > 0;
              const cov = r.coverage ?? 0;
              return (
                <article key={r.id} className="panel flex flex-col p-5">
                  <div className="flex items-center gap-3">
                    <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={36} />
                    <div>
                      <p className="text-[16px] font-semibold text-text">{r.symbol}</p>
                      <p className="text-[12px] text-muted">{r.name}</p>
                    </div>
                    <span
                      className={`ml-auto rounded-full px-2.5 py-1 text-[11px] font-medium ${up ? "bg-surface-2 text-text" : "bg-surface-2 text-blaze-3"}`}
                    >
                      {t(up ? "inflationary" : "deflationary")}
                    </span>
                  </div>
                  <p className={`mt-5 text-[34px] font-semibold leading-none tracking-tight tabular-nums ${up ? "text-text" : "text-blaze-3"}`}>
                    {r.annualPct !== null ? signed(r.annualPct) : "—"}
                  </p>
                  <p className="mt-1 text-[12px] text-muted">{t("perYearAt", { days: r.days })}</p>
                  <dl className="mt-5 space-y-2 text-[13px]">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t("issued")}</dt>
                      <dd className="tabular-nums text-text">+{formatCompact(r.issuance, locale)} {r.symbol}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t("burned")}</dt>
                      <dd className="tabular-nums text-text">−{formatCompact(r.burn, locale)} {r.symbol}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t("netUsd")}</dt>
                      <dd className="tabular-nums text-text">
                        {r.netUsd >= 0 ? "+" : "−"}
                        {formatUsdCompact(Math.abs(r.netUsd), locale)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5">
                    <div className="flex justify-between text-[12px] text-muted">
                      <span>{t("coverage")}</span>
                      <span className="tabular-nums text-text">{r.coverage !== null ? formatPct(cov, locale, cov < 10 ? 2 : 1) : "—"}</span>
                    </div>
                    {/* 0–200% scale: the mark in the middle is burn = issuance. */}
                    <div className="relative mt-2 h-2 rounded-full bg-surface-2">
                      <div className="h-2 rounded-full" style={{ width: `${Math.min(cov, 200) / 2}%`, background: "var(--blaze-gradient)" }} />
                      <div className="absolute inset-y-[-3px] left-1/2 w-px bg-text/60" aria-hidden="true" />
                    </div>
                    <p className="mt-1 text-right text-[11px] text-muted/80">{t("balance")}</p>
                  </div>
                  <p className="mt-4 text-[12px] leading-relaxed text-muted">{t(`method.${r.id}`)}</p>
                  <a
                    href={localePath(locale, r.id)}
                    className="mt-auto inline-flex items-center gap-1 pt-5 text-[13px] font-medium text-blaze-2 hover:text-text"
                  >
                    {t("open", { symbol: r.symbol })}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </a>
                </article>
              );
            })}
          </div>
        </section>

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
