"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { setConsent, useConsent } from "./consent";

/** Cookie banner. Only mounted when ads are enabled (see [locale]/layout.tsx). */
export function CookieConsent() {
  const t = useTranslations("cookies");
  const consent = useConsent();
  if (consent !== "unset") return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t("text")}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-col gap-3 rounded-2xl border border-border-strong bg-surface-2/95 p-4 text-sm shadow-2xl shadow-black/60 backdrop-blur sm:flex-row sm:items-center"
    >
      <p className="flex-1 text-muted">
        {t("text")}{" "}
        <Link href="/privacy" className="text-text underline underline-offset-2">
          {t("more")}
        </Link>
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setConsent("rejected")}
          className="rounded-lg border border-border px-3 py-1.5 text-text hover:bg-white/5"
        >
          {t("reject")}
        </button>
        <button
          type="button"
          onClick={() => setConsent("accepted")}
          className="rounded-lg bg-text px-3 py-1.5 font-medium text-bg hover:bg-white"
        >
          {t("accept")}
        </button>
      </div>
    </div>
  );
}
