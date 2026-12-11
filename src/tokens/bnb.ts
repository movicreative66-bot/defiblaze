import type { BnbBurnConfig, TokenConfig } from "./types";

/**
 * BNB (BNB Chain). Burns read from the BNB Chain burn address with Alchemy (archive), total
 * burned from CoinMarketCap's total supply (id 1839, checked in the map endpoint), market data from
 * DefiLlama (chain endpoints). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the official BNB Chain logomark (bnbchain.org brand guidelines, "BNB Chain_Symbol_Yellow.svg"),
 * unaltered, on a dark circle. The guidelines ask for approval before using it; the user chose to
 * use it anyway (2026-12-11). Trademark note in the footer.
 */
export const bnb: TokenConfig<BnbBurnConfig> = {
  id: "bnb",
  symbol: "BNB",
  name: "BNB Chain",
  enabled: true,
  brandColor: "#F0B90B",
  theme: "bnb",
  logo: "/tokens/bnb.svg",
  artOrbs: [
    ["#fff4c7", "#f0b90b"],
    ["#ffe9a3", "#d99a06"],
    ["#fff8dc", "#f8d12f"],
    ["#ffe08a", "#b47b04"],
    ["#fff1b8", "#e8a90a"],
  ],
  sources: {
    defillamaSlug: "bsc",
    priceId: "coingecko:binancecoin",
    cmcId: 1839,
    priceFrom: "2025-12-01",
    defillamaChain: "BSC",
  },
  burn: {
    indexer: "bsc-burn-address",
    network: "bsc",
    burnAddress: "0x000000000000000000000000000000000000dEaD",
    initialSupply: 200_000_000,
    targetSupply: 100_000_000,
    // Real-time burns add ~50–100 BNB a day; Auto-Burns add 1–2M at once.
    autoBurnMin: 100_000,
    measureFrom: "2025-12-01",
    chain: "bnb",
  },
  burnParts: {
    programmatic: { es: "Medido desde dic 2025", en: "Measured since Dec 2025" },
    oneTime: { es: "Auto-Burns y quemas anteriores", en: "Auto-Burns and earlier burns" },
  },
  burnHistorySubtitle: {
    es: "Quema en tiempo real por día: el 10% de las comisiones de la red (sin los Auto-Burn)",
    en: "Real-time burn per day: 10% of network fees (Auto-Burns not included)",
  },
  revenueNote: {
    es: "Según DefiLlama, para BNB Chain las tarifas son las comisiones de las transacciones y los ingresos son el 10% de esas comisiones que se quema.",
    en: "Per DefiLlama, BNB Chain's fees are transaction fees and its revenue is the 10% of those fees that is burned.",
  },
  cardLabels: {
    volume24h: { es: "Volumen DEX 24h", en: "DEX volume 24h" },
    swapFees24h: { es: "Comisiones de red 24h", en: "Network fees 24h" },
    protocolFees24h: { es: "Quemado 24h (USD)", en: "Burned 24h (USD)" },
    coverage: { es: "Se quema el {value} de las comisiones", en: "{value} of fees is burned" },
  },
  sections: {
    burnHistory: true,
    burnByChain: false,
    projection: true,
    tvlVolume: true,
    feesCoverage: false,
    protocolFeeTrend: false,
    volumeByChain: false,
    unlocks: false,
    buybacks: false,
    supplyBalance: false,
    gasMeter: false,
    supplyTarget: true,
  },
  heroSubtitle: {
    es: "La quema de cada día y los Auto-Burn trimestrales, leídos directo de la dirección de quema de BNB Chain, y cuánto falta para llegar a 100 millones.",
    en: "Every day's burn and the quarterly Auto-Burns, read straight from BNB Chain's burn address, and how far BNB is from 100 million.",
  },
  description: {
    es: "BNB quema parte de cada comisión de red y una gran cantidad cada trimestre.",
    en: "BNB burns part of every network fee, and a large amount every quarter.",
  },
  mechanism: {
    es: "Desde noviembre de 2021 (BEP-95), el 10% de cada comisión de gas de BNB Chain se quema en el momento. Cada barra es lo que recibió ese día la dirección de quema, sin contar los Auto-Burn trimestrales (que van en la sección «Camino a 100M»).",
    en: "Since November 2021 (BEP-95), 10% of every BNB Chain gas fee is burned on the spot. Each bar is what the burn address received that day, not counting the quarterly Auto-Burns (shown under \"Road to 100M\").",
  },
  milestones: [],
};
