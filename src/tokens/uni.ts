import type { BurnConfig, TokenConfig } from "./types";

/**
 * UNI (Uniswap). Every address, block and date here is verified; sources are in
 * docs/DATA_SOURCES.md.
 *
 * All UNI burns happen on Ethereum (UNI sent to 0x…dEaD). Fees collected on other chains are
 * bridged to Ethereum before being burned, so each burn is attributed to its source chain by
 * how it reaches the burn address (see `BurnAttribution`).
 */

// Ethereum mainnet contracts.
const FIREPIT = "0x0D5Cd355e2aBEB8fb1552F56c965B867346d6721"; // Releaser on Ethereum
const NTT_MANAGER = "0x6569925Aac77D6B8Bb085F31F9828ff80D5a0c44"; // Wormhole NTT manager for UNI
const NTT_TRANSCEIVER = "0x7597C40Fd3df66b750C14ad4D90524e247499011"; // Wormhole transceiver

export const uni: TokenConfig<BurnConfig> = {
  id: "uni",
  symbol: "UNI",
  name: "Uniswap",
  enabled: true,
  brandColor: "#FF007A",
  theme: "violet",
  artOrbs: [
    ["#ff9ad0", "#c04cf0"],
    ["#e9d5ff", "#8b5cf6"],
    ["#ffb38a", "#ff6fb5"],
    ["#a5f3fc", "#7c8cff"],
    ["#f5d0fe", "#c04cf0"],
  ],
  // Official token logo from github.com/Uniswap/assets (MIT), used only to identify the token.
  logo: "/tokens/uni.png",
  sources: {
    defillamaSlug: "uniswap",
    priceId: "coingecko:uniswap",
    cmcId: 7083,
    // UNI launch (2020-09-17).
    priceFrom: "2020-09-17",
  },
  noUnlocks: true,
  burn: {
    indexer: "erc20-transfer-to-burn",
    network: "ethereum",
    tokenAddress: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984",
    decimals: 18,
    burnAddresses: ["0x000000000000000000000000000000000000dEaD"],
    // Block of the UNIfication execution (fee switch + one-time burn). The 28 transfers to 0x…dEaD
    // before it (≈ 49.6K UNI, 2020–2025) are not part of the mechanism.
    startBlock: 24_106_378,
    chains: [
      { chain: "ethereum", attribution: { kind: "releaser-event", releaser: FIREPIT } },
      { chain: "base", attribution: { kind: "l1-bridge", bridge: "0x3154Cf16ccdb4C6d922629664174b904d80F2C35" } },
      { chain: "optimism", attribution: { kind: "l1-bridge", bridge: "0x99C9fc46f92E8a1c0deC1b1747d010903E884bE1" } },
      { chain: "unichain", attribution: { kind: "l1-bridge", bridge: "0x81014F44b0a345033bB2b3B21C7a1A308B35fEeA" } },
      { chain: "worldchain", attribution: { kind: "l1-bridge", bridge: "0x470458C91978D2d929704489Ad730DC3E3001113" } },
      { chain: "soneium", attribution: { kind: "l1-bridge", bridge: "0xeb9bf100225c214Efc3E7C651ebbaDcF85177607" } },
      { chain: "zora", attribution: { kind: "l1-bridge", bridge: "0x3e2Ea9B92B7E48A52296fD261dc26fd995284631" } },
      { chain: "celo", attribution: { kind: "l1-bridge", bridge: "0x9C4955b92F34148dbcfDCD82e9c9eCe5CF2badfe" } },
      { chain: "arbitrum", attribution: { kind: "l1-bridge", bridge: "0xa3A7B6F88361F48403514059F1F16C8E78d60EeC" } },
      { chain: "robinhood", attribution: { kind: "l1-bridge", bridge: "0x85001CC4867C5e1C22dA4B79BB8852B9e2a06da0" } },
      {
        chain: "polygon",
        attribution: { kind: "wormhole-ntt", manager: NTT_MANAGER, transceiver: NTT_TRANSCEIVER, wormholeChainId: 5 },
      },
      {
        chain: "bnb",
        attribution: { kind: "wormhole-ntt", manager: NTT_MANAGER, transceiver: NTT_TRANSCEIVER, wormholeChainId: 4 },
      },
      {
        chain: "arc",
        attribution: { kind: "wormhole-ntt", manager: NTT_MANAGER, transceiver: NTT_TRANSCEIVER, wormholeChainId: 71 },
      },
    ],
    oneTimeBurns: [
      {
        date: "2025-12-27",
        chain: "ethereum",
        amount: 100_000_000,
        label: { es: "Quema única desde el tesoro", en: "One-time treasury burn" },
        txHash: "0x091f0083242a777d55821c1189e568d6d033d9da501b75087dc736fa143d2c1e",
        from: "0x1a9c8182c09f50c8318d769245bea52c32be35bc", // Governance Timelock
      },
    ],
  },
  sections: {
    burnHistory: true,
    burnByChain: true,
    projection: true,
    tvlVolume: true,
    feesCoverage: true,
    protocolFeeTrend: true,
    volumeByChain: true,
    buybacks: false,
    supplyBalance: false,
    gasMeter: false,
    supplyTarget: false,
    unlocks: false,
  },
  description: {
    es: "Las tarifas de protocolo de Uniswap se usan para comprar UNI y quemarlo para siempre.",
    en: "Uniswap protocol fees are used to buy UNI and burn it forever.",
  },
  mechanism: {
    es: "Desde la propuesta UNIfication, una parte de las tarifas de cada intercambio queda como tarifa de protocolo y se acumula en contratos de cada red. Para retirarlas hay que quemar UNI: el UNI se envía a una dirección de quema en Ethereum y sale de circulación. La quema única de 100M UNI desde el tesoro se cuenta aparte.",
    en: "Since the UNIfication proposal, part of every swap fee is kept as a protocol fee and accumulates in contracts on each network. Withdrawing it requires burning UNI: the UNI is sent to a burn address on Ethereum and leaves circulation. The one-time 100M UNI treasury burn is counted separately.",
  },
  milestones: [
    {
      date: "2025-12-27",
      label: { es: "UNIfication: fee switch activo", en: "UNIfication: fee switch live" },
      verified: true,
    },
    {
      date: "2026-07-27",
      label: { es: "Propuesta 100 · v4", en: "Proposal 100 · v4" },
      verified: true,
    },
  ],
};
