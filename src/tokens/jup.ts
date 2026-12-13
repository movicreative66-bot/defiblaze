import type { BuybackTrustConfig, TokenConfig } from "./types";

/**
 * JUP (Jupiter). Fixed supply (the mint has no mint authority, checked on-chain on 2026-12-13);
 * 50% of Jupiter's on-chain revenue buys JUP into the Litterbox Trust (docs.jup.ag, JUP token →
 * Transparency, which publishes the trust wallet). Supply and trust balance read with the Solana
 * RPC; buybacks in USD and fees from DefiLlama (parent protocol "jupiter"); routed volume from
 * DefiLlama aggregators ("jupiter-aggregator"); CoinMarketCap id 29210 (map endpoint, same mint).
 * Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the JUP icon Jupiter serves in its own token API (lite-api.jup.ag/tokens/v2), unaltered,
 * converted to PNG; trademark note in the footer.
 */
export const jup: TokenConfig<BuybackTrustConfig> = {
  id: "jup",
  symbol: "JUP",
  name: "Jupiter",
  enabled: true,
  brandColor: "#3CCFD1",
  theme: "jup",
  logo: "/tokens/jup.png",
  artOrbs: [
    ["#f3ffe0", "#c7f284"],
    ["#e0fbfb", "#3ccfd1"],
    ["#e0f6ff", "#00bef0"],
    ["#eafff6", "#5fe0c0"],
    ["#f6ffe8", "#d8fb9b"],
  ],
  sources: {
    defillamaSlug: "jupiter",
    priceId: "coingecko:jupiter-exchange-solana",
    cmcId: 29210,
    // JUP launch (first Jupuary airdrop).
    priceFrom: "2024-01-31",
    buybacks: "dailyHoldersRevenue",
    aggregatorVolume: "jupiter-aggregator",
  },
  burn: {
    indexer: "spl-buyback-trust",
    network: "solana",
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    // 10B at launch (supply reduction proposal, discuss.jup.ag/t/…/20919).
    initialSupply: 10_000_000_000,
    trust: "6tZT9AUcQn4iHMH79YZEXSy55kDLQ4VbA3PMtfLVNsFX",
    chain: "solana",
  },
  burnParts: {
    programmatic: { es: "Medido a diario", en: "Measured daily" },
    oneTime: { es: "Antes de medir (incluye los 3.000M de 2024)", en: "Before measuring (includes the 3B of 2024)" },
  },
  burnHistorySubtitle: {
    es: "JUP que desapareció del supply por día (la red no puede crear JUP nuevo)",
    en: "JUP removed from the supply per day (the network cannot create new JUP)",
  },
  supplyBalanceText: {
    subtitle: {
      es: "JUP que entra en circulación (desbloqueos) contra JUP que el Litterbox Trust compra y saca del mercado, por día.",
      en: "JUP entering circulation (unlocks) against JUP the Litterbox Trust buys and takes off the market, per day.",
    },
    note: {
      es: "JUP no tiene emisión: el supply total solo puede bajar. Desbloqueado = lo que creció el supply circulante según CoinMarketCap; recomprado = lo que creció el saldo del Litterbox Trust más lo quemado, leído en la red una vez por día. Se mide desde que se agregó JUP, así que los promedios aparecen a partir de los 7 días. Mide la oferta disponible, no la emisión.",
      en: "JUP has no issuance: the total supply can only go down. Unlocked = growth of the circulating supply per CoinMarketCap; bought back = growth of the Litterbox Trust balance plus what was burned, read on-chain once a day. Measured since JUP was added, so averages appear after 7 days. It measures available supply, not issuance.",
    },
    labels: {
      title: { es: "Recompras vs desbloqueos", en: "Buybacks vs unlocks" },
      issuance: { es: "Desbloqueado", en: "Unlocked" },
      burn: { es: "Recomprado", en: "Bought back" },
      inflationary: { es: "Más oferta", en: "More supply" },
      deflationary: { es: "Menos oferta", en: "Less supply" },
      split: { es: "Desbloqueado {issued} · recomprado {burned} por día", en: "Unlocked {issued} · bought back {burned} per day" },
    },
  },
  buybacksNote: {
    es: "Lo que Jupiter gasta cada día en comprar {symbol} para el Litterbox Trust (la mitad de sus ingresos en la cadena), según DefiLlama",
    en: "What Jupiter spends each day buying {symbol} for the Litterbox Trust (half of its on-chain revenue), per DefiLlama",
  },
  revenueNote: {
    es: "Según DefiLlama, para Jupiter las tarifas son lo que pagan los usuarios en todos sus productos y los ingresos la parte que se queda Jupiter; la mitad de los ingresos en la cadena va a recomprar JUP.",
    en: "Per DefiLlama, Jupiter's fees are what users pay across its products and its revenue is the part Jupiter keeps; half of the on-chain revenue goes to buying back JUP.",
  },
  cardLabels: {
    volume24h: { es: "Volumen enrutado 24h", en: "Routed volume 24h" },
    swapFees24h: { es: "Tarifas 24h (todos los productos)", en: "Fees 24h (all products)" },
    protocolFees24h: { es: "Ingresos 24h", en: "Revenue 24h" },
  },
  supplyFirst: true,
  sections: {
    burnHistory: true,
    burnByChain: false,
    projection: false,
    tvlVolume: true,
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
    es: "Recompras del Litterbox Trust, JUP quemado y desbloqueos: si la oferta de JUP en el mercado crece o se achica, leído directo de Solana.",
    en: "Litterbox Trust buybacks, burned JUP and unlocks: whether the JUP supply on the market grows or shrinks, read straight from Solana.",
  },
  description: {
    es: "La mitad de los ingresos de Jupiter en la cadena recompra JUP.",
    en: "Half of Jupiter's on-chain revenue buys back JUP.",
  },
  mechanism: {
    es: "JUP nació con 10.000M y no se puede crear más. La comunidad aprobó quemar 3.000M (propuesta de 2024), y desde febrero de 2025 la mitad de los ingresos en la cadena compra JUP para el Litterbox Trust, que guarda la mayor parte y quemó una porción. Cada barra es el JUP que desapareció del supply ese día.",
    en: "JUP launched with 10B and no more can be created. The community approved burning 3B (a 2024 proposal), and since February 2025 half of the on-chain revenue buys JUP for the Litterbox Trust, which keeps most of it and burned a part. Each bar is the JUP removed from the supply that day.",
  },
  milestones: [{ date: "2025-02-17", label: { es: "Empiezan las recompras", en: "Buybacks start" }, verified: true }],
};
