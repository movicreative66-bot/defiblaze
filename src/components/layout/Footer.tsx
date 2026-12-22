import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { enabledTokens } from "@/tokens";
import { AdSlot } from "../ads/AdSlot";
import { Logo } from "../brand/Logo";

/** Footer with sources, methodology (SPEC §4 definitions), disclaimer and legal links. */
export async function Footer({
  symbol = "UNI",
  tokenId = "uni",
  showMethodology = true,
}: {
  symbol?: string;
  tokenId?: string;
  showMethodology?: boolean;
}) {
  const t = await getTranslations("footer");
  // Hyperliquid and Solana tokens have their own sources and burn definitions.
  const hl = tokenId === "hype";
  const sol = tokenId === "pump";
  const eth = tokenId === "eth";
  const bnb = tokenId === "bnb";
  const cake = tokenId === "cake";
  const link = tokenId === "link";
  // Solana's own token (the `sol` flag above is PUMP, a token on Solana).
  const solana = tokenId === "sol";
  const jupiter = tokenId === "jup";
  const asterDex = tokenId === "aster";
  const skyEco = tokenId === "sky";
  const maple = tokenId === "syrup";
  const tm = await getTranslations(
    hl ? "methodologyHyperliquid" : maple ? "methodologySyrup" : skyEco ? "methodologySky" : asterDex ? "methodologyAster" : jupiter ? "methodologyJup" : solana ? "methodologySol" : sol ? "methodologyPump" : eth ? "methodologyEth" : bnb ? "methodologyBnb" : cake ? "methodologyCake" : link ? "methodologyLink" : "methodology",
  );
  const methodKeys = hl
    ? (["lastDay", "total", "ytd", "projection", "unlocks", "change", "coverage"] as const)
    : maple
      ? (["buybacks", "revenue", "mint", "burns", "change"] as const)
    : skyEco
      ? (["buybacks", "unlocks", "burns", "lastDay", "total", "change"] as const)
    : asterDex
      ? (["burns", "unlocks", "buybacks", "lastDay", "total", "change"] as const)
    : jupiter
      ? (["buybacks", "unlocks", "lastDay", "total", "ytd", "change"] as const)
    : solana
      ? (["issuance", "lastDay", "total", "ytd", "projection", "change"] as const)
    : sol
      ? (["lastDay", "total", "ytd", "projection", "buybacks", "change", "coverage"] as const)
      : eth
        ? (["lastDay", "total", "ytd", "projection", "issuance", "gas", "change"] as const)
        : bnb
          ? (["lastDay", "total", "ytd", "projection", "autoBurn", "change"] as const)
          : cake
            ? (["lastDay", "total", "ytd", "projection", "mint", "change", "coverage"] as const)
          : link
            ? (["lastDay", "total", "ytd", "projection", "revenue", "change"] as const)
          : (["lastDay", "total", "ytd", "projection", "change", "coverage", "missing"] as const);
  const year = new Date().getUTCFullYear();

  return (
    <footer className="mt-12 border-t border-border">
      <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
        {showMethodology ? (
          <section id="methodology" aria-labelledby="methodology-title" className="scroll-mt-32">
            <h2 id="methodology-title" className="text-[15px] font-semibold">
              {tm("title")}
            </h2>
            <div className="mt-4 grid gap-x-8 gap-y-3 text-[13px] leading-relaxed text-muted md:grid-cols-2">
              {methodKeys.map((k) => (
                <p key={k}>{tm(k, { symbol })}</p>
              ))}
              <p>{t("allTimesUtc")}</p>
            </div>
          </section>
        ) : null}

        <div className={`grid gap-8 md:grid-cols-[1.2fr_1fr_1fr_auto] ${showMethodology ? "mt-10 border-t border-border pt-8" : ""}`}>
          <div>
            <Logo idSuffix="footer" />
            <p className="mt-3 max-w-sm text-[13px] text-muted">{t("disclaimer")}</p>
            {hl || sol || solana || jupiter || asterDex || skyEco || maple || eth || bnb || cake || link ? (
              <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-muted/80">
                {t(hl ? "hyperliquidTrademark" : maple ? "syrupTrademark" : skyEco ? "skyTrademark" : asterDex ? "asterTrademark" : jupiter ? "jupTrademark" : solana ? "solTrademark" : sol ? "pumpTrademark" : eth ? "ethTrademark" : bnb ? "bnbTrademark" : cake ? "cakeTrademark" : "linkTrademark")}
              </p>
            ) : null}
          </div>
          <div>
            <h3 className="text-[13px] font-medium text-text">{t("sourcesTitle")}</h3>
            <ul className="mt-2 space-y-1 text-[13px] text-muted">
              <li>
                <a className="hover:text-text" href="https://defillama.com" target="_blank" rel="noopener noreferrer">
                  {t(hl ? "sourceDefillamaHyperliquid" : maple ? "sourceDefillamaSyrup" : skyEco ? "sourceDefillamaSky" : asterDex ? "sourceDefillamaAster" : jupiter ? "sourceDefillamaJup" : solana ? "sourceDefillamaSol" : sol ? "sourceDefillamaPump" : eth ? "sourceDefillamaEth" : bnb ? "sourceDefillamaBnb" : cake ? "sourceDefillamaCake" : link ? "sourceDefillamaLink" : "sourceDefillama")}
                </a>
              </li>
              {hl ? (
                <li>
                  <a className="hover:text-text" href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint" target="_blank" rel="noopener noreferrer">
                    {t("sourceHyperliquid")}
                  </a>
                </li>
              ) : (
                <>
                  <li>
                    <a className="hover:text-text" href="https://coinmarketcap.com/" target="_blank" rel="noopener noreferrer">
                      {t("sourceCmc")}
                    </a>
                  </li>
                  <li>{t(maple ? "sourceSyrupChain" : skyEco ? "sourceSkyChain" : asterDex ? "sourceAsterChain" : jupiter ? "sourceJupChain" : solana ? "sourceSolanaChain" : sol ? "sourceSolana" : eth ? "sourceEthereum" : bnb ? "sourceBnbChain" : cake ? "sourceCake" : link ? "sourceLink" : "sourceOnchain")}</li>
                </>
              )}
            </ul>
          </div>
          {/* Every coin page, linked from every page (internal links for readers and crawlers). */}
          <nav aria-labelledby="footer-tokens-title">
            <h3 id="footer-tokens-title" className="text-[13px] font-medium text-text">
              {t("tokensTitle")}
            </h3>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] text-muted">
              {enabledTokens().map((tk) => (
                <li key={tk.id}>
                  <Link className="hover:text-text" href={`/${tk.id}`}>
                    {t("tokenLink", { name: tk.name, symbol: tk.symbol })}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Footer" className="flex flex-col gap-1.5 text-[13px] text-muted md:items-end">
            {showMethodology ? (
              <a className="hover:text-text" href="#methodology">
                {t("methodology")}
              </a>
            ) : null}
            <Link className="hover:text-text" href="/compare">
              {t("compare")}
            </Link>
            <Link className="hover:text-text" href="/radar">
              {t("opportunities")}
            </Link>
            <Link className="hover:text-text" href="/whales">
              {t("whales")}
            </Link>
            <Link className="hover:text-text" href="/about">
              {t("about")}
            </Link>
            <Link className="hover:text-text" href="/contact">
              {t("contact")}
            </Link>
            <Link className="hover:text-text" href="/privacy">
              {t("privacy")}
            </Link>
            <Link className="hover:text-text" href="/terms">
              {t("terms")}
            </Link>
            <span className="mt-2 text-muted/70">{t("rights", { year })}</span>
          </nav>
        </div>

        <AdSlot position="footer" className="mt-8" />
      </div>
    </footer>
  );
}
