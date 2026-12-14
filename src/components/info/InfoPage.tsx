import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Footer } from "../layout/Footer";
import { Header } from "../layout/Header";

/** Shell shared by the About and Contact pages: header, back link, title, lead and footer. */
export async function InfoPage({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  const t = await getTranslations("legal");
  return (
    <>
      <Header />
      <main className="mx-auto max-w-[820px] px-4 py-10 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("back")}
        </Link>
        <h1 className="fade-up mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="fade-up mt-3 max-w-[640px] text-[17px] leading-relaxed text-[var(--body-strong)]">{lead}</p>
        <div className="mt-10 space-y-10">{children}</div>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}

/** A titled block of the About/Contact pages. */
export function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      <div className="mt-3 text-[15px] leading-relaxed text-[var(--body-strong)]">{children}</div>
    </section>
  );
}
