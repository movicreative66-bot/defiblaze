import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { CookieConsent } from "@/components/ads/CookieConsent";
import { fontVariables } from "@/lib/fonts";
import { ADSENSE_CLIENT, ADS_ENABLED, SITE_URL } from "@/lib/site";
import { routing } from "@/i18n/routing";
import "../globals.css";

// Only the locales listed in routing are generated; anything else is a 404 in the static export.
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "DefiBlaze",
  // AdSense site verification (does not load any ad or cookie).
  other: { "google-adsense-account": ADSENSE_CLIENT },
};

export const viewport: Viewport = {
  themeColor: "#0E0A1C",
  colorScheme: "dark",
};

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return (
    <html lang={locale} className={`${fontVariables} antialiased`}>
      <body className="min-h-dvh bg-bg text-text">
        <NextIntlClientProvider>
          {children}
          {ADS_ENABLED ? <CookieConsent /> : null}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
