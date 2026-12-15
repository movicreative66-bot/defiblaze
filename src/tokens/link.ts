import type { ReserveConfig, TokenConfig } from "./types";

/**
 * LINK (Chainlink). LINK is not burned: Chainlink buys it with revenue and keeps it in the
 * Chainlink Reserve, whose address is published at metrics.chain.link/reserve (Etherscan link).
 * The reserve's LINK balance is read from the LINK contract on Ethereum with Alchemy (archive
 * eth_call). Market and protocol data from DefiLlama (protocol "chainlink") and CoinMarketCap
 * (id 1975, checked in the map endpoint). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: Chainlink's hexagon mark in its brand blue, drawn as a plain SVG; trademark note in the
 * footer.
 */
export const link: TokenConfig<ReserveConfig> = {
  id: "link",
  symbol: "LINK",
  name: "Chainlink",
  enabled: true,
  brandColor: "#375BD2",
  theme: "link",
  logo: "/tokens/link.svg",
  artOrbs: [
    ["#e8eeff", "#375bd2"],
    ["#e3f2ff", "#3d8bfd"],
    ["#eef0ff", "#6a86e6"],
    ["#e6ecff", "#1a2b6b"],
    ["#f0f4ff", "#8aa4ff"],
  ],
  sources: {
    defillamaSlug: "chainlink",
    priceId: "coingecko:chainlink",
    cmcId: 1975,
    priceFrom: "2025-08-01",
    tokenVolume: true,
  },
  cardLabels: {
    volume24h: { es: "Volumen de LINK 24h", en: "LINK volume 24h" },
    swapFees24h: { es: "Tarifas 24h", en: "Fees 24h" },
    protocolFees24h: { es: "Ingresos 24h", en: "Revenue 24h" },
    coverage: { es: "El {value} de las tarifas va a la Reserve", en: "{value} of fees goes to the Reserve" },
  },
  burn: {
    indexer: "erc20-reserve",
    network: "ethereum",
    tokenAddress: "0x514910771AF9Ca656af840dff83E8264EcF986CA",
    decimals: 18,
    reserve: "0x9A709B7B69EA42D5eeb1ceBC48674C69E1569eC6",
    // The only outflow ever is a 1 LINK test sent back on 2025-08-02 (checked with Alchemy asset
    // transfers on 2026-12-11), so measuring starts the day after.
    measureFrom: "2025-08-03",
    chain: "ethereum",
  },
  burnParts: {
    programmatic: { es: "Desde ago 2025", en: "Since Aug 2025" },
    oneTime: { es: "Antes", en: "Before" },
  },
  wording: {
    burnGroup: { es: "LINK acumulado en la Chainlink Reserve", en: "LINK accumulated in the Chainlink Reserve" },
    lastDay: { es: "Último día acumulado", en: "Last day accumulated" },
    ytd: { es: "Acumulado en {year}", en: "Accumulated in {year}" },
    sinceMeasured: { es: "Acumulado desde el {date}", en: "Accumulated since {date}" },
    total: { es: "Total en la Reserve", en: "Total in the Reserve" },
    historyTitle: { es: "Historial de la Reserve", en: "Reserve history" },
    metaTitle: {
      es: "Chainlink Reserve (LINK): compras, total acumulado y proyección",
      en: "Chainlink Reserve (LINK): purchases, total accumulated and projection",
    },
  },
  burnHistorySubtitle: {
    es: "LINK que entró a la Chainlink Reserve por día",
    en: "LINK added to the Chainlink Reserve per day",
  },
  supplyBalanceText: {
    subtitle: {
      es: "LINK liberado a circulación contra LINK que entró a la Reserve, por día. Si la Reserve guarda más de lo que se libera, hay menos {symbol} disponible en el mercado.",
      en: "LINK released into circulation against LINK added to the Reserve, per day. When the Reserve takes more than is released, less {symbol} is available on the market.",
    },
    note: {
      es: "Lo liberado es cuánto creció ese día el supply en circulación que informa CoinMarketCap (guardado una vez por día desde que empezó la medición, así que este balance se completa con el tiempo). Lo acumulado es exacto y sale del saldo de LINK de la Reserve. El LINK de la Reserve no se quema: queda guardado y se puede usar más adelante.",
      en: "Released is how much the circulating supply reported by CoinMarketCap grew that day (saved once a day since measuring started, so this balance fills in over time). Accumulated is exact and comes from the Reserve's LINK balance. LINK in the Reserve is not burned: it is held and can be used later.",
    },
    labels: {
      title: { es: "Liberado vs acumulado", en: "Released vs accumulated" },
      issuance: { es: "Liberado", en: "Released" },
      burn: { es: "A la Reserve", en: "To the Reserve" },
      inflationary: { es: "Más LINK en el mercado", en: "More LINK on the market" },
      deflationary: { es: "Menos LINK en el mercado", en: "Less LINK on the market" },
      split: { es: "Liberado {issued} · a la Reserve {burned} por día", en: "Released {issued} · to the Reserve {burned} per day" },
    },
  },
  revenueNote: {
    es: "Según DefiLlama, para Chainlink las tarifas son lo que pagan los usuarios por sus servicios y los ingresos son el LINK que pasa a la Chainlink Reserve.",
    en: "Per DefiLlama, Chainlink's fees are what users pay for its services and its revenue is the LINK moved into the Chainlink Reserve.",
  },
  sections: {
    burnHistory: true,
    burnByChain: false,
    projection: true,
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
    es: "Cuánto LINK compra Chainlink con sus ingresos y guarda en la Chainlink Reserve, leído directo de la cadena, y cuánto LINK nuevo se libera a circulación.",
    en: "How much LINK Chainlink buys with its revenue and keeps in the Chainlink Reserve, read straight from the chain, and how much new LINK is released into circulation.",
  },
  description: {
    es: "Chainlink no quema LINK: lo compra con sus ingresos y lo guarda en la Chainlink Reserve.",
    en: "Chainlink does not burn LINK: it buys it with its revenue and keeps it in the Chainlink Reserve.",
  },
  mechanism: {
    es: "Cada barra es el LINK que entró ese día a la Chainlink Reserve, medido en el contrato de LINK al inicio de cada día UTC. Las compras llegan una vez por semana. Ese LINK sale del mercado, pero no se destruye.",
    en: "Each bar is the LINK added to the Chainlink Reserve that day, measured on the LINK contract at the start of each UTC day. Purchases arrive once a week. That LINK leaves the market, but it is not destroyed.",
  },
  milestones: [],
};
