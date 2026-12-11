import { ImageResponse } from "next/og";
import { routing } from "@/i18n/routing";
import { enabledTokens, getToken } from "@/tokens";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => enabledTokens().map((t) => ({ locale, token: t.id })));
}

// Static Open Graph image (logo + token name), rendered once at build time.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "DefiBlaze";
export const dynamic = "force-static";

export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token: tokenId } = await params;
  const token = getToken(tokenId);
  const symbol = token?.symbol ?? tokenId.toUpperCase();
  const name = token?.name ?? "";
  const tagline = locale === "es" ? "Quema de tokens en tiempo real" : "Token burn tracker";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "radial-gradient(90% 70% at 85% 0%, rgba(124,58,237,0.35), rgba(14,10,28,0) 60%), #0E0A1C",
          color: "#F4F1FF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <defs>
              <linearGradient id="g" x1="0.2" y1="1" x2="0.7" y2="0">
                <stop offset="0" stopColor="#5B21B6" />
                <stop offset="0.55" stopColor="#8B5CF6" />
                <stop offset="1" stopColor="#C084FC" />
              </linearGradient>
            </defs>
            <path
              fill="url(#g)"
              d="M16.4 1.6c.5 3.9 3.3 6.2 5.6 8.9 2.3 2.7 4 5.6 4 9.2 0 5.9-4.5 10.7-10 10.7S6 25.6 6 19.9c0-3.4 1.6-6.4 4.1-8.3-.2 2.3.5 4.4 2.2 5.6-.6-4.9 1.1-11.1 4.1-15.6Z"
            />
            <path
              fill="#E9D5FF"
              d="M16.6 13.6c3 2.6 5.2 5 5.2 8.3 0 3.4-2.6 6.1-5.8 6.1s-5.8-2.7-5.8-6.1c0-1.9.9-3.6 2.3-4.7.1 1.5.8 2.6 1.9 3.1-.2-2.4.6-4.8 2.2-6.7Z"
            />
          </svg>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
            <span>Defi</span>
            <span>Blaze</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 700, letterSpacing: -3 }}>
            {symbol}
            <span style={{ color: "#A39CC0", marginLeft: 24, fontWeight: 500 }}>{name}</span>
          </div>
          <div style={{ display: "flex", fontSize: 36, color: "#A39CC0" }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", height: 8, width: "100%", borderRadius: 8, background: "linear-gradient(90deg,#2EE6F0,#7C8CFF,#C04CF0,#FF6FB5)" }} />
      </div>
    ),
    size,
  );
}
