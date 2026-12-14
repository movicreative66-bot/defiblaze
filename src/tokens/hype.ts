import type { HyperliquidBurnConfig, TokenConfig } from "./types";

/**
 * HYPE (Hyperliquid). Every id and address here was checked against the official info API
 * (https://api.hyperliquid.xyz/info); sources are in docs/DATA_SOURCES.md.
 *
 * Hyperliquid has no burn transfer like UNI: trading fees go to the Assistance Fund, which buys
 * HYPE on the spot order book and keeps it. Validators decided in December 2025 to treat the
 * fund's HYPE as burned. Gas spent on HyperCore/HyperEVM is also destroyed and shows up as a lower
 * `totalSupply`.
 */
export const hype: TokenConfig<HyperliquidBurnConfig> = {
  id: "hype",
  symbol: "HYPE",
  name: "Hyperliquid",
  enabled: true,
  brandColor: "#50D2C1",
  theme: "hype",
  // Official blob logo from the Hyperliquid brand kit (hyperliquid.gitbook.io/hyperliquid-docs/brand-kit),
  // unaltered, on the brand's dark color. Trademark of Hyper Foundation; used only to identify the token.
  logo: "/tokens/hype.svg",
  artOrbs: [
    ["#e6fff9", "#50d2c1"],
    ["#d6fff4", "#2bb59f"],
    ["#f2fffb", "#97fce4"],
    ["#c9fff0", "#1f9e8a"],
    ["#e9fff9", "#6ee7d0"],
  ],
  sources: {
    defillamaSlug: "hyperliquid",
    priceId: "coingecko:hyperliquid",
    cmcId: 32196,
    // HYPE genesis (2024-11-29).
    priceFrom: "2024-11-29",
  },
  yearBackfill: "protocolFees",
  burn: {
    indexer: "hyperliquid-assistance-fund",
    network: "hypercore",
    tokenId: "0x0d01dc56dcaaca66ad901c959b4011ec",
    spotPair: "@107",
    fund: "0xfefefefefefefefefefefefefefefefefefefefe",
    maxSupply: 1_000_000_000,
    chain: "hypercore",
  },
  burnParts: {
    programmatic: { es: "Medido a diario", en: "Measured daily" },
    oneTime: { es: "Saldo previo + gas", en: "Earlier balance + gas" },
  },
  unlocks: {
    kind: "hyperliquid-staked-wallet",
    // Received exactly 238,000,000 HYPE at genesis (2024-11-29): the 23.8% core contributors
    // allocation. Its monthly unstakes are reported as Hyperliquid Labs payouts (The Block).
    wallet: "0x43e9abea1910387c4292bca4b94de81462f8a251",
    genesisAmount: 238_000_000,
    label: { es: "Contribuidores principales (23,8%)", en: "Core contributors (23.8%)" },
  },
  sections: {
    burnHistory: true,
    burnByChain: false,
    projection: true,
    tvlVolume: true,
    feesCoverage: true,
    protocolFeeTrend: true,
    volumeByChain: false,
    buybacks: false,
    supplyBalance: false,
    gasMeter: false,
    supplyTarget: false,
    unlocks: true,
  },
  heroSubtitle: {
    es: "Recompras del Assistance Fund, proyección anual y calendario de desbloqueos: todo lo que sale de circulación de HYPE, leído directo de Hyperliquid.",
    en: "Assistance Fund buybacks, annual projection and unlock calendar: everything that leaves HYPE's circulation, read straight from Hyperliquid.",
  },
  description: {
    es: "Las tarifas de trading de Hyperliquid recompran HYPE, y el Assistance Fund lo retira de circulación.",
    en: "Hyperliquid trading fees buy back HYPE, and the Assistance Fund takes it out of circulation.",
  },
  mechanism: {
    es: "Casi todas las tarifas de trading van al Assistance Fund, que compra HYPE en el mercado spot y lo guarda. En diciembre de 2025 los validadores decidieron tratar ese HYPE como quemado. Cada barra es el HYPE que el fondo compró ese día, leído de sus operaciones en HyperCore.",
    en: "Almost all trading fees go to the Assistance Fund, which buys HYPE on the spot market and keeps it. In December 2025 validators decided to treat that HYPE as burned. Each bar is the HYPE the fund bought that day, read from its trades on HyperCore.",
  },
  milestones: [],
};
