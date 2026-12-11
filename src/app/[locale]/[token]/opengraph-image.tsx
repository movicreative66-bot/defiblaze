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
          background: "radial-gradient(90% 70% at 85% 0%, rgba(255,110,0,0.22), rgba(10,10,12,0) 60%), #0A0A0C",
          color: "#F5F5F7",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <defs>
              <linearGradient id="g" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="#FF3D00" />
                <stop offset="0.55" stopColor="#FF8A00" />
                <stop offset="1" stopColor="#FFC400" />
              </linearGradient>
            </defs>
            <path
              fill="url(#g)"
              d="M16 2c1.6 4.6 8 8.4 8 16.3C24 23.6 20.4 28 16 28s-8-4.4-8-9.7c0-4 2-6.6 4-8.4 0 2.6 1 4.4 2.6 5.1C14.2 10.4 14.8 5.6 16 2Z"
            />
            <path
              fill="#0A0A0C"
              d="M16.2 15.6c1.1 2.4 3.8 3.6 3.8 6.6a4 4 0 0 1-8 0c0-1.9 1.3-3.1 2.5-3.8.2 1.1.8 1.8 1.6 2.1-.4-1.7-.3-3.4.1-4.9Z"
            />
          </svg>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
            <span>Defi</span>
            <span style={{ color: "#FF8A00" }}>Blaze</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 700, letterSpacing: -3 }}>
            {symbol}
            <span style={{ color: "#9A9AA5", marginLeft: 24, fontWeight: 500 }}>{name}</span>
          </div>
          <div style={{ display: "flex", fontSize: 36, color: "#9A9AA5" }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", height: 8, width: "100%", borderRadius: 8, background: "linear-gradient(90deg,#FF3D00,#FF8A00,#FFC400)" }} />
      </div>
    ),
    size,
  );
}
