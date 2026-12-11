import { defineRouting } from "next-intl/routing";

export const locales = ["es", "en"] as const;
export type AppLocale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "es",
  // Every URL carries its locale (/es/uni, /en/uni). There is no middleware in a static export.
  localePrefix: "always",
});
