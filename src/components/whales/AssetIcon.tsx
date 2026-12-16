/**
 * Round icon of a tracked asset: the site's own logo when there is one (public/tokens), otherwise a colored
 * disc with a short mark. Wrapped coins use their coin's logo. Works in server and client components.
 */
const LOGO: Record<string, string> = {
  ETH: "/tokens/eth.svg",
  WETH: "/tokens/eth.svg",
  BNB: "/tokens/bnb.svg",
  WBNB: "/tokens/bnb.svg",
  CAKE: "/tokens/cake.png",
  LINK: "/tokens/link.svg",
  JUP: "/tokens/jup.png",
  PUMP: "/tokens/pump.svg",
  SOL: "/tokens/sol.png",
  UNI: "/tokens/uni.png",
  ASTER: "/tokens/aster.png",
  HYPE: "/tokens/hype.svg",
};

const MARK: Record<string, { bg: string; text: string }> = {
  BTC: { bg: "#f7931a", text: "₿" },
  WBTC: { bg: "#f7931a", text: "₿" },
  BTCB: { bg: "#f7931a", text: "₿" },
  USDT: { bg: "#26a17b", text: "₮" },
  USDC: { bg: "#2775ca", text: "$" },
  DAI: { bg: "#f5ac37", text: "◈" },
  FDUSD: { bg: "#00b386", text: "F" },
  AAVE: { bg: "#9c5fc0", text: "A" },
  QNT: { bg: "#1f2937", text: "Q" },
  XLM: { bg: "#e5e7eb", text: "✦" },
};

export function AssetIcon({ asset, size = 22 }: { asset: string; size?: number }) {
  const logo = LOGO[asset];
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element -- static export, self-hosted logos
    return <img src={logo} alt="" width={size} height={size} loading="lazy" decoding="async" className="shrink-0 rounded-full bg-white/5" style={{ width: size, height: size }} />;
  }
  const m = MARK[asset] ?? { bg: "#64748b", text: asset.slice(0, 1) };
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ width: size, height: size, background: m.bg, fontSize: Math.round(size * 0.55) }}>
      {m.text}
    </span>
  );
}
