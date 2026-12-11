import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";
import { fontVariables } from "@/lib/fonts";
import { DEFAULT_TOKEN_ID } from "@/tokens";
import { localePath } from "@/lib/site";
import "./globals.css";

// The site has two root layouts ("/" and "/[locale]"), so the 404 page is global (out/404.html).
export const metadata: Metadata = {
  title: "404 · DefiBlaze",
  robots: { index: false },
};

export default function GlobalNotFound() {
  return (
    <html lang="en" className={`${fontVariables} antialiased`}>
      <body className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg p-6 text-center text-text">
        <Logo idSuffix="404" />
        <div>
          <p className="num text-5xl font-semibold text-blaze">404</p>
          <p className="mt-2 text-muted">Página no encontrada · Page not found</p>
        </div>
        <div className="flex gap-3 text-sm">
          <a className="rounded-lg border border-border px-4 py-2 hover:bg-surface-2" href={localePath("es", DEFAULT_TOKEN_ID)}>
            Ir a DefiBlaze
          </a>
          <a className="rounded-lg border border-border px-4 py-2 hover:bg-surface-2" href={localePath("en", DEFAULT_TOKEN_ID)}>
            Go to DefiBlaze
          </a>
        </div>
      </body>
    </html>
  );
}
