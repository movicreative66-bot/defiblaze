import type { Metadata } from "next";
import { fontVariables } from "@/lib/fonts";
import { ADSENSE_CLIENT, SITE_URL } from "@/lib/site";
import "../globals.css";

// Root layout for "/" only. The site itself lives under /[locale] (its own root layout).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "DefiBlaze",
  robots: { index: false, follow: true },
  // AdSense site verification (does not load any ad or cookie).
  other: { "google-adsense-account": ADSENSE_CLIENT },
};

export default function RedirectLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fontVariables} antialiased`}>
      <body className="min-h-dvh bg-bg text-text">{children}</body>
    </html>
  );
}
