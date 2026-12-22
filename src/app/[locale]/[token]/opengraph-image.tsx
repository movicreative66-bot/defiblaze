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
  // Same palettes as the page themes in globals.css.
  const p =
    token?.theme === "syrup"
      ? { glow: "rgba(255,122,47,0.3)", bg: "#0D0806", bg0: "rgba(13,8,6,0)", text: "#FFF4E8", muted: "#B8A493", f1: "#8A2F0C", f2: "#FF7A2F", f3: "#FFB547", f4: "#FFF4E8", bar: "linear-gradient(90deg,#D9541E,#FF7A2F,#FFB547)" }
      : token?.theme === "sky"
      ? { glow: "rgba(27,201,255,0.3)", bg: "#07091A", bg0: "rgba(7,9,26,0)", text: "#F2F4FF", muted: "#9A9FC4", f1: "#3B2A9A", f2: "#1BC9FF", f3: "#EF7AD8", f4: "#F2F4FF", bar: "linear-gradient(90deg,#7B5CFF,#1BC9FF,#EF7AD8)" }
      : token?.theme === "aster"
      ? { glow: "rgba(242,183,126,0.3)", bg: "#0B0A09", bg0: "rgba(11,10,9,0)", text: "#FFF6EC", muted: "#AB9F92", f1: "#7A3F14", f2: "#F2B77E", f3: "#FFE0BD", f4: "#FFF6EC", bar: "linear-gradient(90deg,#C9783A,#F2B77E,#FFE0BD)" }
      : token?.theme === "jup"
      ? { glow: "rgba(60,207,209,0.3)", bg: "#080B12", bg0: "rgba(8,11,18,0)", text: "#EFFAF6", muted: "#8FA0AD", f1: "#0D4A63", f2: "#3CCFD1", f3: "#C7F284", f4: "#EFFAF6", bar: "linear-gradient(90deg,#00BEF0,#3CCFD1,#C7F284)" }
      : token?.theme === "sol"
      ? { glow: "rgba(153,69,255,0.32)", bg: "#0A0712", bg0: "rgba(10,7,18,0)", text: "#F5F0FF", muted: "#A095BD", f1: "#3B1A7A", f2: "#9945FF", f3: "#14F195", f4: "#F5F0FF", bar: "linear-gradient(90deg,#9945FF,#00C2FF,#14F195)" }
      : token?.theme === "link"
      ? { glow: "rgba(55,91,210,0.32)", bg: "#070A16", bg0: "rgba(7,10,22,0)", text: "#EEF2FF", muted: "#8F99BD", f1: "#1A2B6B", f2: "#375BD2", f3: "#5A82F0", f4: "#EEF2FF", bar: "linear-gradient(90deg,#1A2B6B,#375BD2,#5A82F0,#AAC3FF)" }
      : token?.theme === "cake"
      ? { glow: "rgba(31,199,212,0.28)", bg: "#0B0814", bg0: "rgba(11,8,20,0)", text: "#F4F0FF", muted: "#9D94B8", f1: "#3B2370", f2: "#7645D9", f3: "#1FC7D4", f4: "#F4F0FF", bar: "linear-gradient(90deg,#7645D9,#1FC7D4,#8FF3FA)" }
      : token?.theme === "bnb"
      ? { glow: "rgba(240,185,11,0.28)", bg: "#0C0B07", bg0: "rgba(12,11,7,0)", text: "#FFF9E8", muted: "#A89E80", f1: "#6B5204", f2: "#D99A06", f3: "#F0B90B", f4: "#FFF9E8", bar: "linear-gradient(90deg,#8A6A05,#D99A06,#F0B90B,#FFE17A)" }
      : token?.theme === "eth"
      ? { glow: "rgba(98,126,234,0.32)", bg: "#090A14", bg0: "rgba(9,10,20,0)", text: "#EEF0FF", muted: "#9399B8", f1: "#343A6B", f2: "#627EEA", f3: "#8A92D8", f4: "#EEF0FF", bar: "linear-gradient(90deg,#454A75,#627EEA,#8A92D8,#C3CCFF)" }
      : token?.theme === "pump"
      ? { glow: "rgba(34,197,94,0.32)", bg: "#0B0C0E", bg0: "rgba(11,12,14,0)", text: "#F0FFF5", muted: "#94A89B", f1: "#15803D", f2: "#22C55E", f3: "#66FF99", f4: "#F0FDF4", bar: "linear-gradient(90deg,#16A34A,#4ADE80,#66FF99,#D9F99D)" }
      : token?.theme === "hype"
      ? { glow: "rgba(31,158,138,0.4)", bg: "#06110F", bg0: "rgba(6,17,15,0)", text: "#ECFFFA", muted: "#8FB5AC", f1: "#0F6B5D", f2: "#2BB59F", f3: "#6EE7D0", f4: "#E6FFF9", bar: "linear-gradient(90deg,#7CC6FF,#50D2C1,#97FCE4,#C6F57A)" }
      : { glow: "rgba(124,58,237,0.35)", bg: "#0E0A1C", bg0: "rgba(14,10,28,0)", text: "#F4F1FF", muted: "#A39CC0", f1: "#5B21B6", f2: "#8B5CF6", f3: "#C084FC", f4: "#E9D5FF", bar: "linear-gradient(90deg,#2EE6F0,#7C8CFF,#C04CF0,#FF6FB5)" };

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
          background: `radial-gradient(90% 70% at 85% 0%, ${p.glow}, ${p.bg0} 60%), ${p.bg}`,
          color: p.text,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <defs>
              <linearGradient id="g" x1="0.2" y1="1" x2="0.7" y2="0">
                <stop offset="0" stopColor={p.f1} />
                <stop offset="0.55" stopColor={p.f2} />
                <stop offset="1" stopColor={p.f3} />
              </linearGradient>
            </defs>
            <path
              fill="url(#g)"
              d="M16.4 1.6c.5 3.9 3.3 6.2 5.6 8.9 2.3 2.7 4 5.6 4 9.2 0 5.9-4.5 10.7-10 10.7S6 25.6 6 19.9c0-3.4 1.6-6.4 4.1-8.3-.2 2.3.5 4.4 2.2 5.6-.6-4.9 1.1-11.1 4.1-15.6Z"
            />
            <path
              fill={p.f4}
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
            <span style={{ color: p.muted, marginLeft: 24, fontWeight: 500 }}>{name}</span>
          </div>
          <div style={{ display: "flex", fontSize: 36, color: p.muted }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", height: 8, width: "100%", borderRadius: 8, background: p.bar }} />
      </div>
    ),
    size,
  );
}
