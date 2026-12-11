"use client";

/**
 * AD NETWORK ADAPTER — the single place to plug in the ad provider (AdSense or another network).
 *
 * To activate (Phase 4):
 *   1. Set NEXT_PUBLIC_ADS_ENABLED=true.
 *   2. Put the provider's script URL in AD_SCRIPT_SRC and its unit markup in renderUnit().
 * Ads only load after the visitor accepts cookies in <CookieConsent /> (needed for EU/UK visitors).
 */
import Script from "next/script";
import { useConsent } from "./consent";

export type AdPosition = "top" | "mid" | "footer";

/** Provider script, e.g. "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXX". */
const AD_SCRIPT_SRC = "";

function renderUnit(position: AdPosition) {
  // Replace with the provider's markup (e.g. <ins class="adsbygoogle" data-ad-slot="…" />).
  return <span className="text-xs text-muted/60" data-ad-position={position} />;
}

export function AdUnit({ position }: { position: AdPosition }) {
  const consent = useConsent();
  if (consent !== "accepted") return null;
  return (
    <>
      {AD_SCRIPT_SRC ? <Script src={AD_SCRIPT_SRC} strategy="lazyOnload" crossOrigin="anonymous" /> : null}
      {renderUnit(position)}
    </>
  );
}
