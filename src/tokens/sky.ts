import type { TokenConfig, TreasuryBuybackConfig } from "./types";

/**
 * SKY (Sky Protocol, formerly MakerDAO; MKR → SKY at 1:24,000). ERC-20 on Ethereum; no SKY has
 * been minted since June 2025 (mint transfers read on-chain on 2026-12-13). The Smart Burn Engine
 * buys SKY with protocol surplus on a Uniswap v2 USDS/SKY pair: the flapper (chainlog MCD_FLAP)
 * reports `gem()` = SKY, `pair()` and `receiver()` = MCD_PAUSE_PROXY (Sky's treasury), all read
 * on-chain. Fees, revenue and TVL from DefiLlama ("sky"); volume from CoinMarketCap (id 33038).
 * Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the SKY logo published for this contract in the Trust Wallet assets repository,
 * unaltered; trademark note in the footer.
 */
export const sky: TokenConfig<TreasuryBuybackConfig> = {
  id: "sky",
  symbol: "SKY",
  name: "Sky",
  enabled: true,
  brandColor: "#1BC9FF",
  theme: "sky",
  logo: "/tokens/sky.png",
  artOrbs: [
    ["#e4f6ff", "#1bc9ff"],
    ["#ece6ff", "#7b5cff"],
    ["#ffe6f8", "#ef7ad8"],
    ["#e8eaff", "#9b8bff"],
    ["#e8faff", "#5fd8ff"],
  ],
  sources: {
    defillamaSlug: "sky",
    priceId: "coingecko:sky",
    cmcId: 33038,
    // SKY launched with the Sky rebrand (September 2024).
    priceFrom: "2024-09-18",
    tokenVolume: true,
  },
  noUnlocks: true,
  burn: {
    indexer: "erc20-treasury-buyback",
    network: "ethereum",
    tokenAddress: "0x56072C95FAA701256059aa122697B133aDEd9279",
    decimals: 18,
    pair: "0x2621cc0b3f3c079c1db0e80794aa24976f0b9e3c",
    treasury: "0xbe8e3e3618f7474f8cb1d074a26affef007e98fb",
    // Early September 2024, before SKY's first transfer (2024-09-17).
    startBlock: 20_700_000,
    // 2025-02-24 spell: the protocol's USDS/SKY liquidity came out of the pair (UniV2 Burn event
    // in the same tx), 990.1M SKY to the treasury that were not bought.
    liquidityWithdrawals: ["0x395e70dfbb3b3a23fbfd0e7a4ad659c77302e2f5923606e006e981097cc27ef9"],
    chain: "ethereum",
  },
  wording: {
    lastDay: { es: "Último día quemado por el tesoro", en: "Last day burned by the treasury" },
    total: { es: "Total quemado por el tesoro", en: "Total burned by the treasury" },
    historyTitle: { es: "Quemas del tesoro", en: "Treasury burns" },
  },
  burnHistorySubtitle: {
    es: "SKY que el tesoro de Sky (Pause Proxy) quemó por día: pocas quemas, en fechas puntuales",
    en: "SKY burned by Sky's treasury (Pause Proxy) per day: few burns, on specific dates",
  },
  supplyBalanceText: {
    subtitle: {
      es: "SKY que entra en circulación (desbloqueos) contra SKY que el protocolo recompra con sus ganancias, por día.",
      en: "SKY entering circulation (unlocks) against SKY the protocol buys back with its surplus, per day.",
    },
    note: {
      es: "SKY no se emite desde junio de 2025. Desbloqueado = lo que creció el supply circulante según CoinMarketCap; recomprado = el SKY que el Smart Burn Engine compró en Uniswap y llegó al tesoro de Sky, leído en la red. El tesoro puede volver a usar ese SKY (por ejemplo, para recompensas). Los desbloqueos se miden desde que se agregó SKY, así que los promedios aparecen a partir de los 7 días.",
      en: "No SKY has been minted since June 2025. Unlocked = growth of the circulating supply per CoinMarketCap; bought back = SKY the Smart Burn Engine bought on Uniswap and delivered to Sky's treasury, read on-chain. The treasury can use that SKY again (for example, for rewards). Unlocks are measured since SKY was added, so averages appear after 7 days.",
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
    es: "{symbol} que el Smart Burn Engine compra cada día y llega al tesoro de Sky, leído en la red y valuado al precio de ese día",
    en: "{symbol} the Smart Burn Engine buys each day and delivers to Sky's treasury, read on-chain and valued at that day's price",
  },
  revenueNote: {
    es: "Según DefiLlama, para Sky las tarifas son lo que pagan quienes toman préstamos y los ingresos lo que queda después de pagar los rendimientos de USDS; con parte de eso se recompra SKY.",
    en: "Per DefiLlama, Sky's fees are what borrowers pay and its revenue is what is left after paying USDS savings yields; part of that buys back SKY.",
  },
  cardLabels: {
    volume24h: { es: "Volumen de SKY 24h", en: "SKY volume 24h" },
    swapFees24h: { es: "Tarifas 24h", en: "Fees 24h" },
    protocolFees24h: { es: "Ingresos 24h", en: "Revenue 24h" },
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
    es: "Recompras del Smart Burn Engine, quemas del tesoro y desbloqueos: si la oferta de SKY crece o se achica, leído directo de Ethereum.",
    en: "Smart Burn Engine buybacks, treasury burns and unlocks: whether the SKY supply grows or shrinks, read straight from Ethereum.",
  },
  description: {
    es: "Las ganancias de Sky (ex MakerDAO) recompran SKY todo el día.",
    en: "Sky's (formerly MakerDAO) surplus buys back SKY all day long.",
  },
  mechanism: {
    es: "SKY reemplazó a MKR (1 MKR = 24.000 SKY). Con parte de sus ganancias, Sky compra SKY en Uniswap cada media hora con el Smart Burn Engine y lo manda a su tesoro; de vez en cuando el tesoro quema una parte. Cada barra es el SKY que el tesoro quemó ese día.",
    en: "SKY replaced MKR (1 MKR = 24,000 SKY). With part of its surplus, Sky buys SKY on Uniswap every half hour with the Smart Burn Engine and sends it to its treasury; now and then the treasury burns part of it. Each bar is the SKY the treasury burned that day.",
  },
  milestones: [],
};
