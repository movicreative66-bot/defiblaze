import type { SolanaBurnConfig, TokenConfig } from "./types";

/**
 * PUMP (Pump.fun). Mint, burn wallets and mechanism checked on the official token page
 * (https://pump.fun/pump-token) and on-chain with Solana RPC; sources in docs/DATA_SOURCES.md.
 *
 * Half of Pump.fun's net revenue buys PUMP on the open market and burns it (SPL burnChecked)
 * from the two burn wallets the official page lists. The mint authority is revoked, so the
 * supply can only go down by burning.
 *
 * Logo: the official pump.fun logomark (vector from pump.fun's own site), unaltered, on a dark
 * circle, used only to identify the token. Pump.fun publishes no brand kit and its trademark
 * guidelines ask for permission; the site owner chose to use it anyway (2026-12-11).
 */
export const pump: TokenConfig<SolanaBurnConfig> = {
  id: "pump",
  symbol: "PUMP",
  name: "Pump.fun",
  enabled: true,
  brandColor: "#66FF99",
  theme: "pump",
  logo: "/tokens/pump.svg",
  artOrbs: [
    ["#eafff1", "#66ff99"],
    ["#d9ffe6", "#22c55e"],
    ["#f4fff8", "#a7ffc8"],
    ["#ccf7dc", "#16a34a"],
    ["#e6fff0", "#4ade80"],
  ],
  sources: {
    defillamaSlug: "pump",
    priceId: "coingecko:pump-fun",
    // Pump.fun (PUMP), Solana mint pumpCmXq…9Dfn: checked in the CMC map endpoint.
    cmcId: 36507,
    // PUMP token sale (2025-07-12).
    priceFrom: "2025-07-12",
    buybacks: "dailyHoldersRevenue",
  },
  yearBackfill: "buybacks",
  burn: {
    indexer: "solana-spl-burn",
    network: "solana",
    mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn",
    decimals: 6,
    initialSupply: 1_000_000_000_000,
    burners: [
      // Burn addresses listed on pump.fun/pump-token; token account = the PUMP account each one burns from.
      { wallet: "2ifjKjqtETDeHXKsrRxeKWUuwUtXxNS4HepT6eftj6Qz", tokenAccount: "7rGfGqbxRH5GaVW7q3FoELfJ2qYF4wqKRtgmKysD7Zuu" },
      { wallet: "78hoB7emUo7zF5kdNf9TFxzpLRKCy8Jgft5cu69Byuax", tokenAccount: "78TsNCAkm7iZvsjN3Df1pevrkymCGbP8xeMsVrPHJK4Z" },
    ],
    measureFrom: "2026-12-10",
    chain: "solana",
  },
  burnParts: {
    programmatic: { es: "Medido a diario", en: "Measured daily" },
    oneTime: { es: "Quemas anteriores", en: "Earlier burns" },
  },
  sections: {
    burnHistory: true,
    burnByChain: false,
    projection: true,
    tvlVolume: true,
    feesCoverage: true,
    protocolFeeTrend: false,
    volumeByChain: false,
    supplyBalance: false,
    gasMeter: false,
    supplyTarget: false,
    unlocks: false,
    buybacks: true,
  },
  heroSubtitle: {
    es: "Recompras diarias, quema medida on-chain y proyección anual: todo lo que Pump.fun saca de circulación de PUMP, leído directo de Solana.",
    en: "Daily buybacks, burns measured on-chain and annual projection: everything Pump.fun takes out of PUMP's circulation, read straight from Solana.",
  },
  description: {
    es: "La mitad de los ingresos de Pump.fun recompra PUMP en el mercado y lo quema.",
    en: "Half of Pump.fun's revenue buys PUMP on the market and burns it.",
  },
  mechanism: {
    es: "Desde el 28 de abril de 2026, el 50% de los ingresos netos de Pump.fun compra PUMP en el mercado abierto y lo quema desde dos billeteras publicadas. Cada barra es el PUMP quemado ese día, sumando cada instrucción de quema en Solana.",
    en: "Since April 28, 2026, 50% of Pump.fun's net revenue buys PUMP on the open market and burns it from two published wallets. Each bar is the PUMP burned that day, adding up every burn instruction on Solana.",
  },
  milestones: [
    {
      date: "2026-04-28",
      label: { es: "Quema única + 50% de ingresos a recompra", en: "One-time burn + 50% of revenue to buybacks" },
      verified: true,
    },
  ],
};
