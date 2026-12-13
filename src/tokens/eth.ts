import type { EthBurnConfig, TokenConfig } from "./types";

/**
 * ETH (Ethereum). Burn read block by block with Alchemy, issuance estimated from the Beacon
 * chain, market data from DefiLlama (chain endpoints) and CoinMarketCap (id 1027, checked in the
 * map endpoint). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the ETH diamond from ethereum.org/assets (eth-diamond-purple.svg), unaltered, on a light
 * circle. ethereum.org material is CC BY 4.0 unless marked otherwise (its Terms of use); credited
 * in the footer.
 */
export const eth: TokenConfig<EthBurnConfig> = {
  id: "eth",
  symbol: "ETH",
  name: "Ethereum",
  enabled: true,
  brandColor: "#8A92B2",
  theme: "eth",
  logo: "/tokens/eth.svg",
  artOrbs: [
    ["#f2f3ff", "#8a92b2"],
    ["#e3e6ff", "#627eea"],
    ["#f7f8ff", "#c3ccff"],
    ["#dfe3ff", "#454a75"],
    ["#eef0ff", "#9fa8da"],
  ],
  sources: {
    defillamaSlug: "ethereum",
    priceId: "coingecko:ethereum",
    cmcId: 1027,
    // London upgrade (2021-08-05): first day with a burn.
    priceFrom: "2021-08-05",
    defillamaChain: "Ethereum",
  },
  burn: {
    indexer: "eth-base-fee",
    network: "ethereum",
    burnStart: "2021-08-05",
    // Issuance is loaded from 30 days before the first run and then grows by one day per day.
    issuanceFrom: "2026-11-11",
    measureFrom: "2026-12-01",
    chain: "ethereum",
  },
  burnParts: {
    programmatic: { es: "Medido exacto", en: "Measured exactly" },
    oneTime: { es: "2021–2026 (estimado)", en: "2021–2026 (estimated)" },
  },
  burnHistorySubtitle: {
    es: "ETH quemado por día, medido bloque por bloque",
    en: "ETH burned per day, measured block by block",
  },
  revenueNote: {
    es: "Según DefiLlama, para Ethereum las tarifas son el gas que pagan los usuarios (más las tarifas de blobs) y los ingresos son la parte que se quema (tarifa base y blobs).",
    en: "Per DefiLlama, Ethereum's fees are the gas users pay (plus blob fees) and its revenue is the part that is burned (base fee and blobs).",
  },
  cardLabels: {
    volume24h: { es: "Volumen DEX 24h", en: "DEX volume 24h" },
    swapFees24h: { es: "Comisiones de red 24h", en: "Network fees 24h" },
    protocolFees24h: { es: "Quemado 24h (USD)", en: "Burned 24h (USD)" },
    coverage: { es: "Se quema el {value} de las comisiones", en: "{value} of fees is burned" },
  },
  supplyFirst: true,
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
    supplyBalance: true,
    gasMeter: true,
    supplyTarget: false,
  },
  heroSubtitle: {
    es: "Quema medida bloque por bloque, emisión contra quema y un termómetro de comisiones: si ETH se está volviendo más escaso o no, leído directo de Ethereum.",
    en: "Burn measured block by block, issuance versus burn and a fee thermometer: whether ETH is getting scarcer or not, read straight from Ethereum.",
  },
  description: {
    es: "Cada transacción en Ethereum quema su tarifa base para siempre.",
    en: "Every Ethereum transaction burns its base fee forever.",
  },
  mechanism: {
    es: "Desde agosto de 2021 (EIP-1559), cada bloque quema su tarifa base, y desde 2024 también la tarifa de los blobs que usan las L2. Cada barra es el ETH quemado ese día, sumado bloque por bloque.",
    en: "Since August 2021 (EIP-1559), every block burns its base fee, and since 2024 also the fee of the blobs L2s use. Each bar is the ETH burned that day, added up block by block.",
  },
  milestones: [
    { date: "2021-08-05", label: { es: "London: empieza la quema", en: "London: burning starts" }, verified: true },
    { date: "2022-09-15", label: { es: "The Merge", en: "The Merge" }, verified: true },
    { date: "2024-03-13", label: { es: "Dencun: blobs", en: "Dencun: blobs" }, verified: true },
  ],
};
