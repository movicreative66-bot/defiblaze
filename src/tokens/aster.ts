import type { Bep20BurnConfig, TokenConfig } from "./types";

/**
 * ASTER (Aster, perpetual and spot DEX). Fixed supply of 8B on BNB Chain (totalSupply read
 * on-chain on 2026-12-13); burned by sending it to 0x…dEaD, read transfer by transfer with
 * Alchemy. Buybacks in USD, fees and TVL from DefiLlama (parent protocol "aster"); DefiLlama
 * publishes no dailyRevenue for Aster, so the "revenue" series is the buybacks
 * (dailyHoldersRevenue). Perp volume is a paid DefiLlama endpoint (HTTP 402), so the 24h volume is
 * the token's (CoinMarketCap id 36341, same contract). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the ASTER logo published for this contract in the Trust Wallet assets repository,
 * unaltered; trademark note in the footer.
 */
export const aster: TokenConfig<Bep20BurnConfig> = {
  id: "aster",
  symbol: "ASTER",
  name: "Aster",
  enabled: true,
  brandColor: "#F2B77E",
  theme: "aster",
  logo: "/tokens/aster.png",
  artOrbs: [
    ["#fff3e4", "#f2b77e"],
    ["#fff8ef", "#ffe0bd"],
    ["#ffeede", "#c9783a"],
    ["#fff5ea", "#f7c99a"],
    ["#fffaf3", "#ffe6c8"],
  ],
  sources: {
    defillamaSlug: "aster",
    priceId: "coingecko:aster-2",
    cmcId: 36341,
    // Added to CoinMarketCap on 2025-04-25; DefiLlama prices start around the September 2025 launch.
    priceFrom: "2025-09-17",
    buybacks: "dailyHoldersRevenue",
    revenueSeries: "dailyHoldersRevenue",
    tokenVolume: true,
  },
  burn: {
    indexer: "bep20-burn-address",
    network: "bsc",
    tokenAddress: "0x000ae314e2a2172a039b26378814c252734f556a",
    burnAddress: "0x000000000000000000000000000000000000dEaD",
    maxSupply: 8_000_000_000,
    chain: "bsc",
  },
  burnHistorySubtitle: {
    es: "ASTER enviado a la dirección de quema por día: las quemas cada dos semanas y las extraordinarias",
    en: "ASTER sent to the burn address per day: the fortnightly burns and the extraordinary ones",
  },
  supplyBalanceText: {
    subtitle: {
      es: "ASTER que entra en circulación (desbloqueos) contra ASTER que se quema para siempre, por día.",
      en: "ASTER entering circulation (unlocks) against ASTER burned for good, per day.",
    },
    note: {
      es: "ASTER no tiene emisión: el supply total es de 8.000M y solo puede bajar. Desbloqueado = lo que creció el supply circulante según CoinMarketCap; quemado = el ASTER enviado a la dirección de quema, leído en la red. Lo recomprado no se cuenta: se reparte entre quienes hacen staking (veASTER), no sale del mercado. Los desbloqueos se miden desde que se agregó ASTER, así que los promedios aparecen a partir de los 7 días.",
      en: "ASTER has no issuance: the total supply is 8B and can only go down. Unlocked = growth of the circulating supply per CoinMarketCap; burned = ASTER sent to the burn address, read on-chain. Bought-back ASTER is not counted: it is shared among stakers (veASTER), it does not leave the market. Unlocks are measured since ASTER was added, so averages appear after 7 days.",
    },
    labels: {
      title: { es: "Quemas vs desbloqueos", en: "Burns vs unlocks" },
      issuance: { es: "Desbloqueado", en: "Unlocked" },
      burn: { es: "Quemado", en: "Burned" },
      inflationary: { es: "Más oferta", en: "More supply" },
      deflationary: { es: "Menos oferta", en: "Less supply" },
      split: { es: "Desbloqueado {issued} · quemado {burned} por día", en: "Unlocked {issued} · burned {burned} per day" },
    },
  },
  buybackBox: {
    note: {
      es: "Recompras en USD según DefiLlama (desde el 17 jun 2026, el 99% de las tarifas diarias); en ASTER, al precio de cada día, así que es aproximado. El ASTER recomprado se reparte entre quienes hacen staking (veASTER): no se quema. Lo quemado es exacto, leído en BNB Chain. DefiLlama a veces publica las recompras con uno o dos días de atraso.",
      en: "Buybacks in USD per DefiLlama (since Jun 17, 2026, 99% of daily fees); in ASTER at each day's price, so approximate. Bought-back ASTER is shared among stakers (veASTER): it is not burned. Burned is exact, read on BNB Chain. DefiLlama sometimes publishes buybacks a day or two late.",
    },
  },
  buybacksNote: {
    es: "Lo que Aster gasta cada día en recomprar {symbol} con sus tarifas para repartirlo entre quienes hacen staking, según DefiLlama",
    en: "What Aster spends each day buying back {symbol} with its fees to share among stakers, per DefiLlama",
  },
  revenueNote: {
    es: "DefiLlama no publica ingresos de Aster: acá «ingresos» son las recompras de ASTER (desde el 17 jun 2026, el 99% de las tarifas diarias de la plataforma, según DefiLlama).",
    en: "DefiLlama publishes no revenue for Aster: here \"revenue\" is the ASTER buybacks (since Jun 17, 2026, 99% of the platform's daily fees, per DefiLlama).",
  },
  cardLabels: {
    volume24h: { es: "Volumen de ASTER 24h", en: "ASTER volume 24h" },
    swapFees24h: { es: "Tarifas 24h", en: "Fees 24h" },
    protocolFees24h: { es: "Recompras 24h", en: "Buybacks 24h" },
  },
  supplyFirst: true,
  sections: {
    burnHistory: true,
    burnByChain: false,
    projection: false,
    tvlVolume: false,
    feesCoverage: false,
    protocolFeeTrend: false,
    volumeByChain: false,
    unlocks: false,
    buybacks: true,
    supplyBalance: true,
    gasMeter: false,
    supplyTarget: false,
  },
  heroSubtitle: {
    es: "Quemas cada dos semanas, quemas extraordinarias, recompras y desbloqueos: si la oferta de ASTER crece o se achica, leído directo de BNB Chain.",
    en: "Fortnightly burns, extraordinary burns, buybacks and unlocks: whether the ASTER supply grows or shrinks, read straight from BNB Chain.",
  },
  description: {
    es: "Las tarifas de Aster recompran ASTER y se quema una cantidad igual.",
    en: "Aster's fees buy back ASTER and an equal amount is burned.",
  },
  mechanism: {
    es: "ASTER tiene un supply fijo de 8.000M en BNB Chain. Según DefiLlama, desde el 17 jun 2026 el 99% de las tarifas diarias recompra ASTER para quienes hacen staking, y cada dos semanas se quema de la reserva una cantidad igual; además hubo quemas extraordinarias grandes. Cada barra es el ASTER enviado a la dirección de quema ese día.",
    en: "ASTER has a fixed supply of 8B on BNB Chain. Per DefiLlama, since Jun 17, 2026 99% of daily fees buy back ASTER for stakers, and every two weeks an equal amount is burned from the reserve; there were also large extraordinary burns. Each bar is the ASTER sent to the burn address that day.",
  },
  milestones: [{ date: "2026-06-17", label: { es: "Recompras con el 99% de las tarifas", en: "Buybacks with 99% of fees" }, verified: true }],
};
