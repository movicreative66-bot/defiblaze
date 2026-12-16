import { ArrowRight, Ban, Code2, Clock, Database, Flame, Handshake } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { REPO_URL } from "@/lib/site";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo";
import { enabledTokens } from "@/tokens";

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "about" });
  return pageMetadata({ locale: locale as AppLocale, segments: ["about"], title: t("metaTitle"), description: t("metaDescription") });
}

const PRINCIPLES = [
  { key: "noFake", icon: Ban },
  { key: "sources", icon: Database },
  { key: "openSource", icon: Code2 },
  { key: "independent", icon: Handshake },
] as const;

/** Who runs the site, what it tracks, where the numbers come from and how they are checked. */
export default async function AboutPage() {
  const t = await getTranslations("about");
  const locale = (await getLocale()) as AppLocale;
  const tSeo = await getTranslations("seo");
  const tokens = enabledTokens();
  const linkCls = "text-text underline decoration-white/30 underline-offset-2 hover:decoration-white";

  return (
    <InfoPage title={t("title")} lead={t("lead")}>
      <PageJsonLd locale={locale} trail={[{ name: tSeo("crumb.about"), segments: ["about"] }]} />
      <InfoSection title={t("whatTitle")}>
        <p>{t("whatBody", { count: tokens.length })}</p>
        <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {tokens.map((tk) => (
            <li key={tk.id}>
              <Link
                href={`/${tk.id}`}
                className="panel flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:border-white/20"
              >
                <TokenBadge symbol={tk.symbol} color={tk.brandColor} logo={tk.logo} size={26} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-text">{tk.symbol}</span>
                  <span className="block truncate text-xs text-muted">{tk.name}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </InfoSection>

      <InfoSection title={t("howTitle")}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {PRINCIPLES.map(({ key, icon: Icon }) => (
            <li key={key} className="panel p-4">
              <div className="flex items-center gap-2 text-text">
                <Icon className="size-4 text-[var(--accent-magenta)]" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold">{t(`principles.${key}.title`)}</h3>
              </div>
              <p className="mt-1.5 text-[14px] text-muted">
                {key === "openSource"
                  ? t.rich(`principles.${key}.body`, {
                      repo: (chunks) => (
                        <a className={linkCls} href={REPO_URL} target="_blank" rel="noopener noreferrer">
                          {chunks}
                        </a>
                      ),
                    })
                  : t(`principles.${key}.body`)}
              </p>
            </li>
          ))}
        </ul>
      </InfoSection>

      <InfoSection title={t("updatesTitle")}>
        <p className="flex gap-2">
          <Clock className="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
          <span>{t("updatesBody")}</span>
        </p>
      </InfoSection>

      <InfoSection title={t("notTitle")}>
        <p>
          {t.rich("notBody", {
            terms: (chunks) => (
              <Link className={linkCls} href="/terms">
                {chunks}
              </Link>
            ),
          })}
        </p>
        <p className="mt-3">{t("adsBody")}</p>
      </InfoSection>

      <section className="panel flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex gap-3">
          <Flame className="mt-0.5 size-5 shrink-0 text-[var(--accent-magenta)]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-text">{t("ctaTitle")}</h2>
            <p className="mt-1 text-[14px] text-muted">{t("ctaBody")}</p>
          </div>
        </div>
        <Link
          href="/contact"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-text hover:bg-white/15"
        >
          {t("ctaButton")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>
    </InfoPage>
  );
}
