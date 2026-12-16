import { ArrowLeft, Info } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/format";
import { Footer } from "../layout/Footer";
import { Header } from "../layout/Header";

// Draft texts for review (SPEC §8). Edit them in messages/*.json under legal.privacy / legal.terms.
const DRAFT_DATE = "2026-12-16";

export async function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const t = await getTranslations("legal");
  const locale = await getLocale();
  // Contact (privacy s4) and Changes (terms s5) stay last; Premium sections were added in phase P4.
  const sections = kind === "privacy" ? [1, 2, 3, 5, 4] : [1, 2, 3, 4, 6, 7, 8, 5];

  return (
    <>
      <Header />
      <main className="mx-auto max-w-[760px] px-4 py-10 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("back")}
        </Link>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">{t(`${kind}.title`)}</h1>
        <p className="mt-2 text-sm text-muted">{t("updated", { date: formatDay(DRAFT_DATE, locale, "long") })}</p>
        <div role="note" className="mt-6 flex gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-[13px] text-amber-100/90">
          <Info className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" />
          {t("draft")}
        </div>
        <article className="mt-8 space-y-6 text-[15px] leading-relaxed text-[var(--body-strong)]">
          <p>{t(`${kind}.intro`)}</p>
          {sections.map((n) => (
            <section key={n}>
              <h2 className="text-base font-semibold text-text">{t(`${kind}.s${n}Title`)}</h2>
              <p className="mt-1.5">{t(`${kind}.s${n}Body`)}</p>
            </section>
          ))}
        </article>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}
