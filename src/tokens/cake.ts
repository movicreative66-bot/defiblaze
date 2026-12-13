import type { MintBurnConfig, TokenConfig } from "./types";

/**
 * CAKE (PancakeSwap). Mints and burns read from the CAKE contract on BNB Chain with Alchemy
 * (archive eth_call), market and protocol data from DefiLlama (protocol "pancakeswap") and
 * CoinMarketCap (id 7186, checked in the map endpoint). Sources in docs/DATA_SOURCES.md.
 *
 * Logo: the CAKE image PancakeSwap serves for its own token list
 * (tokens.pancakeswap.finance/images/<CAKE address>.png), unaltered. No brand terms were found;
 * trademark note in the footer.
 */
export const cake: TokenConfig<MintBurnConfig> = {
  id: "cake",
  symbol: "CAKE",
  name: "PancakeSwap",
  enabled: true,
  brandColor: "#1FC7D4",
  theme: "cake",
  logo: "/tokens/cake.png",
  artOrbs: [
    ["#e6fbfd", "#1fc7d4"],
    ["#f1e9ff", "#7645d9"],
    ["#fff3e0", "#d1884f"],
    ["#e0f8fa", "#0fa3b1"],
    ["#ece4ff", "#9a6aff"],
  ],
  sources: {
    defillamaSlug: "pancakeswap",
    priceId: "coingecko:pancakeswap-token",
    cmcId: 7186,
    priceFrom: "2025-12-01",
  },
  burn: {
    indexer: "bep20-mint-burn",
    network: "bsc",
    tokenAddress: "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82",
    decimals: 18,
    burnAddress: "0x000000000000000000000000000000000000dEaD",
    measureFrom: "2025-12-01",
    chain: "bnb",
    burnSources: {
      burnWallet: "0xceba60280fb0ecd9a5a26a1552b90944770a4a0e",
      emissionsWallet: "0xa5f8c5dbd5f286960b9d90548680ae5ebff07652",
    },
  },
  burnParts: {
    programmatic: { es: "Medido desde dic 2025", en: "Measured since Dec 2025" },
    oneTime: { es: "Antes de dic 2025", en: "Before Dec 2025" },
  },
  // The dead address balance counts every burn, including CAKE minted and burned without ever
  // circulating; the labels say "gross" and the burn-sources section shows the split.
  wording: {
    burnGroup: { es: "Quema bruta de CAKE", en: "Gross CAKE burn" },
    lastDay: { es: "Último día quemado (bruto)", en: "Last day burned (gross)" },
    sinceMeasured: { es: "Quemado bruto desde el {date}", en: "Gross burned since {date}" },
    ytd: { es: "Quemado bruto en {year}", en: "Gross burned in {year}" },
    total: { es: "Total quemado (bruto)", en: "Total burned (gross)" },
  },
  cardLabels: {
    volume24h: { es: "Volumen de PancakeSwap 24h", en: "PancakeSwap volume 24h" },
  },
  burnHistorySubtitle: {
    es: "CAKE enviado a la dirección de quema por día (bruto: incluye emisión que se quemó sin circular)",
    en: "CAKE sent to the burn address per day (gross: includes emission burned without circulating)",
  },
  supplyBalanceText: {
    subtitle: {
      es: "CAKE nuevo emitido (minteado) contra CAKE quemado, por día. Si la quema supera la emisión, el supply de {symbol} en circulación baja.",
      en: "New CAKE minted against CAKE burned, per day. When the burn beats the mint, {symbol}'s circulating supply goes down.",
    },
    note: {
      es: "Las dos cifras son exactas y salen del contrato de CAKE en BNB Chain: la emisión es lo que creció el supply total ese día y la quema es lo que recibió la dirección de quema (0x…dEaD). Los montos son grandes porque gran parte de lo que se emite se quema la misma semana; lo que importa es el balance neto. Como se emite y se quema en tandas semanales, cada período se mide entre dos momentos justo después de una quema semanal, así no mezcla la emisión de una semana con una quema que todavía no pasó.",
      en: "Both figures are exact and come from the CAKE contract on BNB Chain: the mint is how much the total supply grew that day and the burn is what the burn address (0x…dEaD) received. The amounts are large because much of what is minted is burned the same week; what matters is the net change. Since minting and burning come in weekly batches, each period runs between two moments right after a weekly burn, so it never mixes a week's mint with a burn that has not happened yet.",
    },
  },
  supplyFirst: true,
  sections: {
    burnHistory: true,
    burnByChain: false,
    // A gross-burn projection (≈8× the circulating supply) would mislead: most minted CAKE is burned
    // the same week. The issuance vs burn section shows the net instead.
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
    es: "Cuánto CAKE se emite y cuánto se quema cada día, leído directo del contrato en BNB Chain: si CAKE se está volviendo más escaso o no.",
    en: "How much CAKE is minted and how much is burned every day, read straight from the contract on BNB Chain: whether CAKE is getting scarcer or not.",
  },
  description: {
    es: "PancakeSwap emite CAKE como recompensas y quema CAKE enviándolo a la dirección de quema.",
    en: "PancakeSwap mints CAKE as rewards and burns CAKE by sending it to the burn address.",
  },
  mechanism: {
    es: "Cada barra es el CAKE que recibió ese día la dirección de quema (0x…dEaD), medido en el contrato al inicio de cada día UTC. Ese CAKE no se puede volver a usar.",
    en: "Each bar is the CAKE the burn address (0x…dEaD) received that day, measured on the contract at the start of each UTC day. That CAKE can never be used again.",
  },
  revenueNote: {
    es: "Los ingresos del protocolo no equivalen al CAKE quemado: la parte de las recompras que termina en la quema se ve en «De dónde sale el CAKE quemado».",
    en: "Protocol revenue is not the same as CAKE burned: the part of buybacks that ends up burned is shown in \"Where burned CAKE comes from\".",
  },
  milestones: [],
};
