import type { SolFeeBurnConfig, TokenConfig } from "./types";

/**
 * SOL (Solana). Issuance from the Solana JSON-RPC (getInflationGovernor, getInflationRate,
 * getSupply via Alchemy), burned fees from DefiLlama (chain "solana": revenue = the burned half of
 * base fees), market data from DefiLlama and CoinMarketCap (id 5426, checked in the map endpoint on
 * 2026-12-13). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the SOL image of Solana Labs' official token list (github.com/solana-labs/token-list,
 * assets/mainnet/So11111111111111111111111111111111111111112/logo.png), unaltered; trademark note
 * in the footer.
 */
export const sol: TokenConfig<SolFeeBurnConfig> = {
  id: "sol",
  symbol: "SOL",
  name: "Solana",
  enabled: true,
  brandColor: "#9945FF",
  theme: "sol",
  logo: "/tokens/sol.png",
  artOrbs: [
    ["#e8fff4", "#14f195"],
    ["#efe3ff", "#9945ff"],
    ["#e0f7ff", "#00c2ff"],
    ["#f3ebff", "#7a2fe0"],
    ["#e6fff5", "#19fb9b"],
  ],
  sources: {
    defillamaSlug: "solana",
    priceId: "coingecko:solana",
    cmcId: 5426,
    // First day of DefiLlama's Solana fee series (checked 2026-12-13).
    priceFrom: "2021-01-17",
    defillamaChain: "Solana",
  },
  burn: {
    indexer: "sol-fee-burn",
    network: "solana",
    // Same start as the other issuance vs burn tokens: one year of daily rows.
    measureFrom: "2025-12-01",
    chain: "solana",
  },
  burnParts: {
    programmatic: { es: "Desde dic 2025", en: "Since Dec 2025" },
    oneTime: { es: "2021–2025", en: "2021–2025" },
  },
  burnHistorySubtitle: {
    es: "SOL quemado por día: la mitad de la comisión base de cada transacción (estimado con DefiLlama)",
    en: "SOL burned per day: half of every transaction's base fee (estimated with DefiLlama)",
  },
  supplyBalanceText: {
    subtitle: {
      es: "SOL nuevo que reciben quienes hacen staking contra SOL quemado en comisiones, por día.",
      en: "New SOL paid to stakers against SOL burned in fees, per day.",
    },
    note: {
      es: "La emisión sale de la tasa de inflación que publica la red (getInflationRate) por el supply total, dividido por los días del año; los días sin lectura propia siguen la reducción oficial del 15% por año. La quema es una estimación: comisiones quemadas en USD (DefiLlama) divididas por el precio del día. El % anual es sobre el supply total.",
      en: "Issuance is the inflation rate the network reports (getInflationRate) times the total supply, divided by the days in a year; days without their own reading follow the official 15% yearly reduction. Burn is an estimate: burned fees in USD (DefiLlama) divided by that day's price. The yearly % is over the total supply.",
    },
  },
  revenueNote: {
    es: "Según DefiLlama, para Solana las tarifas son las comisiones de transacción y los ingresos son la parte que se quema (la mitad de la comisión base).",
    en: "Per DefiLlama, Solana's fees are transaction fees and its revenue is the part that is burned (half of the base fee).",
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
    projection: false,
    tvlVolume: true,
    feesCoverage: false,
    protocolFeeTrend: false,
    volumeByChain: false,
    unlocks: false,
    buybacks: false,
    supplyBalance: true,
    gasMeter: false,
    supplyTarget: false,
  },
  heroSubtitle: {
    es: "Emisión contra quema, día por día: cuánto SOL nuevo se crea, cuánto se quema en comisiones y si el supply crece o se achica.",
    en: "Issuance versus burn, day by day: how much new SOL is created, how much is burned in fees and whether the supply grows or shrinks.",
  },
  description: {
    es: "Cada transacción en Solana quema la mitad de su comisión base.",
    en: "Every Solana transaction burns half of its base fee.",
  },
  mechanism: {
    es: "Cada transacción paga una comisión base de 5.000 lamports por firma; la mitad se quema y la otra mitad va al validador. Desde la SIMD-0096 (feb 2025) la comisión de prioridad va entera al validador y no se quema. Cada barra es el SOL quemado ese día.",
    en: "Every transaction pays a base fee of 5,000 lamports per signature; half is burned and half goes to the validator. Since SIMD-0096 (Feb 2025) the priority fee goes entirely to the validator and is not burned. Each bar is the SOL burned that day.",
  },
  milestones: [{ date: "2025-02-12", label: { es: "SIMD-0096", en: "SIMD-0096" }, verified: true }],
};
