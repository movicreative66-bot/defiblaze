"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/** ES / EN switch that keeps the current page. */
export function LocaleSwitcher() {
  const t = useTranslations("header");
  const locale = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("language")} className="flex h-9 items-center rounded-lg border border-border bg-surface p-0.5 text-xs">
      {routing.locales.map((l) => {
        const active = l === locale;
        return (
          <Link
            key={l}
            href={pathname}
            locale={l}
            hrefLang={l}
            aria-current={active ? "true" : undefined}
            className={`num flex h-full items-center rounded-md px-1.5 font-medium sm:px-2.5 uppercase transition-colors ${
              active ? "bg-surface-2 text-text shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]" : "text-muted hover:text-text"
            }`}
          >
            {l}
          </Link>
        );
      })}
    </nav>
  );
}
