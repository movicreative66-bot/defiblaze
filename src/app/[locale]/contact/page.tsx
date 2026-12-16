import { Bug, Coins, GitBranch, Mail, Megaphone, ShieldAlert, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import type { AppLocale } from "@/i18n/routing";
import { CONTACT_EMAIL, REPO_URL } from "@/lib/site";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contact" });
  return pageMetadata({ locale: locale as AppLocale, segments: ["contact"], title: t("metaTitle"), description: t("metaDescription") });
}

const TOPICS = [
  { key: "data", icon: Bug },
  { key: "coin", icon: Coins },
  { key: "privacy", icon: ShieldCheck },
  { key: "business", icon: Megaphone },
] as const;

/** How to reach the site: one email address, what to write about, and a public GitHub alternative. */
export default async function ContactPage() {
  const t = await getTranslations("contact");
  const locale = (await getLocale()) as AppLocale;
  const tSeo = await getTranslations("seo");
  const linkCls = "text-text underline decoration-white/30 underline-offset-2 hover:decoration-white";

  return (
    <InfoPage title={t("title")} lead={t("lead")}>
      <PageJsonLd locale={locale} trail={[{ name: tSeo("crumb.contact"), segments: ["contact"] }]} />
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="panel group flex items-center gap-4 p-5 transition-colors hover:border-white/20 sm:p-6"
      >
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
          <Mail className="size-5 text-[var(--accent-magenta)]" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs uppercase tracking-wider text-muted">{t("emailLabel")}</span>
          <span className="block break-all text-lg font-semibold text-text group-hover:underline sm:text-xl">
            {CONTACT_EMAIL}
          </span>
        </span>
      </a>

      <InfoSection title={t("topicsTitle")}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {TOPICS.map(({ key, icon: Icon }) => (
            <li key={key} className="panel p-4">
              <div className="flex items-center gap-2 text-text">
                <Icon className="size-4 text-[var(--accent-magenta)]" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold">{t(`topics.${key}.title`)}</h3>
              </div>
              <p className="mt-1.5 text-[14px] text-muted">{t(`topics.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </InfoSection>

      <InfoSection title={t("githubTitle")}>
        <p className="flex gap-2">
          <GitBranch className="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
          <span>
            {t.rich("githubBody", {
              issues: (chunks) => (
                <a className={linkCls} href={`${REPO_URL}/issues`} target="_blank" rel="noopener noreferrer">
                  {chunks}
                </a>
              ),
            })}
          </span>
        </p>
      </InfoSection>

      <div role="note" className="flex gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4 text-[14px] leading-relaxed text-amber-100/90">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden="true" />
        <div>
          <p className="font-semibold text-amber-100">{t("safetyTitle")}</p>
          <p className="mt-1">{t("safetyBody")}</p>
        </div>
      </div>
    </InfoPage>
  );
}
