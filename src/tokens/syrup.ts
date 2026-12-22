import type { MonthlyBuybackConfig, TokenConfig } from "./types";

/**
 * SYRUP (Maple Finance; MPL → SYRUP at 1:100 in Nov 2024). ERC-20 on Ethereum. SYRUP is not burned:
 * new SYRUP is minted every few months to a Maple contract (0xa9466e…, read on-chain), and once a
 * month Maple's Syrup Strategic Fund buys SYRUP with a share of the month's revenue and keeps it
 * (MIP-021, live since 2026-07-13: 10% of revenue below $1.5M, 20% from $1.5M to $2.0M, 30% above).
 * Maple does not publish the fund's wallet, so the buybacks are its official monthly table
 * (maple.finance/transparency/syrup). Fees and revenue from DefiLlama ("maple"); volume from
 * CoinMarketCap (id 33824). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the SYRUP logo published for this contract in the Trust Wallet assets repository,
 * unaltered; trademark note in the footer.
 */
export const syrup: TokenConfig<MonthlyBuybackConfig> = {
  id: "syrup",
  symbol: "SYRUP",
  name: "Maple Finance",
  enabled: true,
  brandColor: "#FF7A2F",
  theme: "syrup",
  logo: "/tokens/syrup.png",
  artOrbs: [
    ["#fff1e4", "#ff7a2f"],
    ["#fff6df", "#ffb547"],
    ["#ffe9dc", "#d9541e"],
    ["#fff3e8", "#ff9a5c"],
    ["#fffaf0", "#ffd28a"],
  ],
  sources: {
    defillamaSlug: "maple",
    priceId: "coingecko:syrup",
    cmcId: 33824,
    // First day CoinMarketCap and DefiLlama have a SYRUP price.
    priceFrom: "2024-11-13",
    tokenVolume: true,
  },
  burn: {
    indexer: "erc20-monthly-buyback",
    network: "ethereum",
    tokenAddress: "0x643C4E15d7d62Ad0aBeC4a9BD4b001aA3Ef52d66",
    decimals: 18,
    // Early September 2024, before SYRUP's first mint (2024-09-12).
    startBlock: 20_700_000,
    // 2024-09-12: 1,000M SYRUP to the MPL migrator and 154.9M to Maple, the token's genesis.
    genesisThrough: "2024-09-12",
    buybacksUrl: "https://maple.finance/transparency/syrup",
    tiers: [
      { upTo: 1_500_000, share: 0.1 },
      { upTo: 2_000_000, share: 0.2 },
      { upTo: null, share: 0.3 },
    ],
    tiersFrom: "2026-07",
    chain: "ethereum",
  },
  noUnlocks: true,
  wording: {
    metaTitle: {
      es: "Recompras de SYRUP (Maple Finance): recompras mensuales, ingresos y emisión | DefiBlaze",
      en: "SYRUP (Maple Finance) buybacks: monthly buybacks, revenue and issuance | DefiBlaze",
    },
  },
  revenueNote: {
    es: "Según DefiLlama, para Maple las tarifas son los intereses que pagan quienes toman préstamos y los ingresos la parte que se queda Maple. Maple informa sus ingresos y recompras por mes: ver la tabla mensual de arriba.",
    en: "Per DefiLlama, Maple's fees are the interest borrowers pay and its revenue is the part Maple keeps. Maple reports its revenue and buybacks by month: see the monthly table above.",
  },
  cardLabels: {
    volume24h: { es: "Volumen de SYRUP 24h", en: "SYRUP volume 24h" },
    swapFees24h: { es: "Tarifas 24h", en: "Fees 24h" },
    protocolFees24h: { es: "Ingresos 24h", en: "Revenue 24h" },
  },
  sections: {
    burnHistory: false,
    burnByChain: false,
    projection: false,
    tvlVolume: false,
    feesCoverage: false,
    protocolFeeTrend: false,
    volumeByChain: false,
    unlocks: false,
    buybacks: false,
    supplyBalance: false,
    gasMeter: false,
    supplyTarget: false,
  },
  heroSubtitle: {
    es: "Recompras mensuales con los ingresos de Maple contra el SYRUP nuevo que se emite: si la oferta crece o se achica, mes a mes.",
    en: "Monthly buybacks from Maple's revenue against the new SYRUP that is minted: whether the supply grows or shrinks, month by month.",
  },
  description: {
    es: "Maple recompra SYRUP cada mes con una parte de sus ingresos.",
    en: "Maple buys back SYRUP every month with part of its revenue.",
  },
  mechanism: {
    es: "SYRUP reemplazó a MPL (1 MPL = 100 SYRUP). Desde julio de 2026 (MIP-021), Maple usa el 10% de los ingresos del mes si son menos de US$1,5M, el 20% entre US$1,5M y US$2M y el 30% por encima, para recomprar SYRUP. Lo comprado queda en el Syrup Strategic Fund: no se quema. Cada pocos meses se emite SYRUP nuevo para Maple.",
    en: "SYRUP replaced MPL (1 MPL = 100 SYRUP). Since July 2026 (MIP-021), Maple spends 10% of the month's revenue if it is under US$1.5M, 20% between US$1.5M and US$2M and 30% above, buying back SYRUP. What it buys stays in the Syrup Strategic Fund: it is not burned. Every few months new SYRUP is minted for Maple.",
  },
  milestones: [],
};
