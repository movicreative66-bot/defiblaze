import type { AppLocale } from "../i18n/routing";

export type Localized = Record<AppLocale, string>;

/** Sections of the token page that can be switched off per token (SPEC §7). */
export type SectionKey =
  | "burnHistory"
  | "burnByChain"
  | "projection"
  | "tvlVolume"
  | "feesCoverage"
  | "protocolFeeTrend"
  | "volumeByChain"
  | "unlocks"
  | "buybacks"
  | "supplyBalance"
  | "gasMeter"
  | "supplyTarget";

export type Address = `0x${string}`;

/** Burn indexer adapters. Each burn mechanism type gets its own adapter (SPEC §7). */
export type BurnIndexerKind = "erc20-transfer-to-burn" | "hyperliquid-assistance-fund" | "solana-spl-burn" | "eth-base-fee" | "bsc-burn-address" | "bep20-mint-burn" | "erc20-reserve" | "sol-fee-burn" | "spl-buyback-trust" | "bep20-burn-address" | "erc20-treasury-buyback" | "erc20-monthly-buyback";

/**
 * How a burn seen on the burn network is attributed to the chain whose fees paid for it.
 * Every address here is verified in docs/DATA_SOURCES.md.
 */
export type BurnAttribution =
  /** Burn made on the burn network itself: the same tx emits the releaser's `Released` event. */
  | { kind: "releaser-event"; releaser: Address }
  /** UNI released on L1 by this chain's canonical bridge and sent straight to the burn address. */
  | { kind: "l1-bridge"; bridge: Address }
  /**
   * UNI bridged with Wormhole NTT: the burn's `from` is the NTT manager and the same tx emits
   * `ReceivedMessage` on the transceiver with this Wormhole chain id as `emitterChainId`.
   */
  | { kind: "wormhole-ntt"; manager: Address; transceiver: Address; wormholeChainId: number };

export interface BurnChainConfig {
  /** Chain id from src/lib/chains.ts (the chain whose protocol fees funded the burn). */
  chain: string;
  attribution: BurnAttribution;
}

export interface BurnConfig {
  indexer: "erc20-transfer-to-burn";
  /** Network where the tokens are actually burned (every burn of UNI happens on Ethereum). */
  network: "ethereum";
  tokenAddress: Address;
  decimals: number;
  burnAddresses: Address[];
  /** First block to index (inclusive). */
  startBlock: number;
  chains: BurnChainConfig[];
  oneTimeBurns: OneTimeBurn[];
}

export interface OneTimeBurn {
  date: string; // YYYY-MM-DD (UTC)
  chain: string;
  amount: number;
  label: Localized;
  txHash: Address;
  /** Sender of the burn transfer (used to recognize it in the logs). */
  from: Address;
}

/**
 * Hyperliquid: trading fees buy the token on the spot order book and the Assistance Fund keeps
 * it; validators treat the fund's holdings as burned. Read from the official info API
 * (https://api.hyperliquid.xyz/info), see docs/DATA_SOURCES.md.
 */
export interface HyperliquidBurnConfig {
  indexer: "hyperliquid-assistance-fund";
  network: "hypercore";
  /** HyperCore token id (tokenDetails). */
  tokenId: `0x${string}`;
  /** Spot pair the fund buys on, as it appears in fills (e.g. "@107" = HYPE/USDC). */
  spotPair: string;
  /** Assistance Fund system address. */
  fund: Address;
  /** Max supply: anything missing from totalSupply has been destroyed (e.g. burned gas). */
  maxSupply: number;
  /** Chain id (src/lib/chains.ts) the daily burn rows are attributed to. */
  chain: string;
}

/**
 * Solana: the protocol buys the token and burns it with SPL `burn`/`burnChecked` from a few fixed
 * wallets (published on its official token page). Read with Solana JSON-RPC, see
 * docs/DATA_SOURCES.md.
 */
export interface SolanaBurnConfig {
  indexer: "solana-spl-burn";
  network: "solana";
  mint: string;
  decimals: number;
  /** Supply at launch: the mint authority is revoked, so anything missing has been burned. */
  initialSupply: number;
  /** Burner wallets and the token account each one burns from (verified on-chain). */
  burners: { wallet: string; tokenAccount: string }[];
  /** First UTC day of the daily rows (everything before it is one "earlier" row). */
  measureFrom: string;
  /** Chain id (src/lib/chains.ts) the daily burn rows are attributed to. */
  chain: string;
}

/**
 * Ethereum: every block burns its base fee (EIP-1559, since London) and blob fee (EIP-4844).
 * Read block by block with Alchemy; issuance estimated from the Beacon chain. See scripts/lib/eth.ts.
 */
export interface EthBurnConfig {
  indexer: "eth-base-fee";
  network: "ethereum";
  /** London (first day with a burn): everything before measureFrom is estimated from DefiLlama. */
  burnStart: string;
  /** First UTC day with an issuance estimate (any day after the Merge, 2022-09-15). */
  issuanceFrom: string;
  /** First UTC day measured exactly, block by block. */
  measureFrom: string;
  chain: string;
}

/**
 * BNB: 10% of every BNB Chain gas fee is burned in real time (BEP-95) and the quarterly Auto-Burn
 * sends BNB to the same burn address, until the supply reaches 100M. Daily rows = the burn address
 * balance at each UTC day start (Alchemy archive); total = initial supply − total supply (CMC).
 */
export interface BnbBurnConfig {
  indexer: "bsc-burn-address";
  network: "bsc";
  burnAddress: Address;
  initialSupply: number;
  /** Auto-Burn goal: burning continues until the total supply reaches this. */
  targetSupply: number;
  /** A single block adding at least this much BNB to the burn address is an Auto-Burn. */
  autoBurnMin: number;
  measureFrom: string;
  chain: string;
}

/**
 * BEP-20 token on BNB Chain that is minted as emissions and burned by sending it to a burn address
 * (CAKE). Daily mint = growth of totalSupply(), daily burn = growth of the burn address balance.
 */
export interface MintBurnConfig {
  indexer: "bep20-mint-burn";
  network: "bsc";
  tokenAddress: Address;
  decimals: number;
  burnAddress: Address;
  measureFrom: string;
  chain: string;
  /**
   * Where the burned tokens come from (CAKE, observed on-chain on 2026-12-13): nearly every burn is
   * one transfer from `burnWallet` to the burn address; what that wallet received since the previous
   * burn tells the burn's sources. `emissionsWallet` gets most of each weekly mint, and what it sends
   * back is emission that was not handed out; tokens minted straight to `burnWallet` are emission
   * burned on arrival; everything else is buybacks and other products.
   */
  burnSources?: { burnWallet: Address; emissionsWallet: Address };
}

/**
 * Token that is not burned but bought with revenue and kept in an on-chain reserve (LINK: the
 * Chainlink Reserve). Daily rows = growth of the reserve's token balance (Alchemy archive eth_call).
 */
export interface ReserveConfig {
  indexer: "erc20-reserve";
  network: "ethereum";
  tokenAddress: Address;
  decimals: number;
  reserve: Address;
  measureFrom: string;
  chain: string;
}

/**
 * Solana's native token: new SOL is minted to stakers every epoch (inflation schedule read from
 * getInflationGovernor / getInflationRate) and half of every base fee is burned. Daily issuance =
 * inflation rate × total supply ÷ days per year (one RPC snapshot per day; earlier days follow the
 * governor's taper from the first snapshot). Daily burn = DefiLlama's burned fees (USD) ÷ the
 * day's price, an estimate.
 */
export interface SolFeeBurnConfig {
  indexer: "sol-fee-burn";
  network: "solana";
  /** First UTC day of the daily rows. */
  measureFrom: string;
  chain: string;
}

/**
 * SPL token with a fixed supply (no mint authority) whose protocol buys it back into a trust wallet
 * (JUP: the Litterbox Trust). One on-chain reading per UTC day: total supply (getTokenSupply; what
 * is missing from `initialSupply` was burned), the trust's balance, and the circulating supply
 * (CoinMarketCap). Bought per day = growth of the trust + burned; unlocked = growth of circulating.
 */
export interface BuybackTrustConfig {
  indexer: "spl-buyback-trust";
  network: "solana";
  mint: string;
  initialSupply: number;
  /** Wallet that owns the trust's token account(s). */
  trust: string;
  chain: string;
}

/**
 * BEP-20 token on BNB Chain with a fixed supply that is burned by sending it to a burn address
 * (ASTER). Every transfer of the token to the burn address is read (exact, full history), and
 * CoinMarketCap's circulating supply is kept once per UTC day: burned vs unlocked per day.
 */
export interface Bep20BurnConfig {
  indexer: "bep20-burn-address";
  network: "bsc";
  tokenAddress: Address;
  burnAddress: Address;
  maxSupply: number;
  chain: string;
}

/**
 * ERC-20 that the protocol buys back on a Uniswap v2 pair into its treasury (SKY: the Smart Burn
 * Engine's flapper, receiver = Pause Proxy). Buybacks (pair → treasury) and burns (treasury → 0x0)
 * are read transfer by transfer; CoinMarketCap's circulating supply is kept once per UTC day.
 */
export interface TreasuryBuybackConfig {
  indexer: "erc20-treasury-buyback";
  network: "ethereum";
  tokenAddress: Address;
  decimals: number;
  /** Uniswap v2 pair the flapper buys on (its `pair()`). */
  pair: Address;
  /** Where bought tokens go (the flapper's `receiver()`). */
  treasury: Address;
  /** First block to read (before the token's first transfer). */
  startBlock: number;
  /** Pair → treasury transfers that were liquidity withdrawals (UniV2 Burn), not buybacks. */
  liquidityWithdrawals: string[];
  chain: string;
}

/**
 * ERC-20 that is not burned: new tokens are minted now and then to the protocol's treasury, and the
 * protocol buys tokens back once a month with a share of its monthly revenue (SYRUP: Maple's
 * MIP-021). Mints and burns are read transfer by transfer on-chain; the monthly buybacks are the
 * table the protocol publishes (`buybacksUrl`), since the buyback wallet is not published.
 */
export interface MonthlyBuybackConfig {
  indexer: "erc20-monthly-buyback";
  network: "ethereum";
  tokenAddress: Address;
  decimals: number;
  /** First block to read (before the token's first transfer). */
  startBlock: number;
  /** Mints on or before this UTC day are the token's genesis (migration), not issuance. */
  genesisThrough: string;
  /** Official page with the "buybacks by month" table. */
  buybacksUrl: string;
  /**
   * Monthly revenue rule (MIP-021): share of the month's revenue spent on buybacks, by revenue tier
   * (USD). The month's revenue is buyback ÷ share, picking the tier the result falls in.
   */
  tiers: { upTo: number | null; share: number }[];
  /** First month the tier rule applies (YYYY-MM). */
  tiersFrom: string;
  chain: string;
}

export type AnyBurnConfig = MonthlyBuybackConfig | TreasuryBuybackConfig | BurnConfig | HyperliquidBurnConfig | SolanaBurnConfig | EthBurnConfig | BnbBurnConfig | MintBurnConfig | ReserveConfig | SolFeeBurnConfig | BuybackTrustConfig | Bep20BurnConfig;

export type SupplyBalanceLabel = "title" | "issuance" | "burn" | "inflationary" | "deflationary" | "split";

/** Texts that replace "burn" wording on the page (`{symbol}`, `{year}`, `{date}` are filled in). */
export type WordingKey = "burnGroup" | "lastDay" | "ytd" | "sinceMeasured" | "total" | "historyTitle" | "metaTitle";

/** Locked allocation tracked on-chain for the unlock calendar. */
export interface UnlockConfig {
  kind: "hyperliquid-staked-wallet";
  /** Wallet that holds the locked allocation (staked) and distributes each unlock. */
  wallet: Address;
  /** Tokens the wallet received at genesis. */
  genesisAmount: number;
  label: Localized;
}

/** Color theme of the token page (see `[data-theme]` in globals.css). */
export type ThemeId = "violet" | "hype" | "pump" | "eth" | "bnb" | "cake" | "link" | "sol" | "jup" | "aster" | "sky" | "syrup";

export interface Milestone {
  date: string; // YYYY-MM-DD (UTC)
  label: Localized;
  /** `false` while the date has not been checked against an official source. */
  verified: boolean;
}

export interface TokenConfig<B extends AnyBurnConfig = AnyBurnConfig> {
  id: string;
  symbol: string;
  name: string;
  enabled: boolean;
  /** Accent color used only for the token badge in the hero/selector. */
  brandColor: string;
  theme: ThemeId;
  /** Gradient [highlight, base] of each sphere orbiting the hero logo (5 spheres). */
  artOrbs: [string, string][];
  /** Token logo under public/ (e.g. "/tokens/uni.png"); the badge falls back to letters without it. */
  logo?: string;
  sources: {
    defillamaSlug: string;
    priceId: string;
    /** CoinMarketCap numeric id. */
    cmcId: number;
    /** First day of the price history (token launch). */
    priceFrom: string;
    /** DefiLlama series with the USD spent on buybacks each day (buybacks section). */
    buybacks?: "dailyHoldersRevenue";
    /**
     * DefiLlama chain name when the token is a chain, not a protocol: TVL from historicalChainTvl
     * and DEX volume from overview/dexs instead of the protocol endpoints.
     */
    defillamaChain?: string;
    /**
     * Not a DEX (DefiLlama has no volume for it): the 24h volume is the token's own trading volume
     * from CoinMarketCap (`volume_24h`), and there is no daily volume history.
     */
    tokenVolume?: true;
    /** DEX aggregator: the 24h volume is the aggregator's routed volume (DefiLlama summary/aggregators/<slug>). */
    aggregatorVolume?: string;
    /** DefiLlama series used as "revenue" when the protocol publishes no dailyRevenue (ASTER: buybacks). */
    revenueSeries?: "dailyHoldersRevenue";
  };
  /** Burn history subtitle when the default ("per day and per chain") does not fit. */
  burnHistorySubtitle?: Localized;
  /**
   * Issuance vs burn is the page's main box: shown first, larger, with the comparison between all
   * tokens that set this.
   */
  supplyFirst?: true;
  /** Issuance vs burn texts when the default (Ethereum validators) does not fit. */
  supplyBalanceText?: { subtitle: Localized; note: Localized; labels?: Partial<Record<SupplyBalanceLabel, Localized>> };
  /** Replaces the "burn" wording when the token is not burned (e.g. accumulated in a reserve). */
  wording?: Partial<Record<WordingKey, Localized>>;
  /**
   * For the yearly ranking: a DefiLlama USD series of what is bought to be burned, used (÷ each
   * day's price, approx.) for the days of the year before burns were read day by day. PUMP's
   * buybacks are burned (they match its on-chain burns within ~3% a day); HYPE's Assistance Fund
   * buys with its holders revenue, which DefiLlama reports as `dailyRevenue` (protocolFees).
   */
  yearBackfill?: "buybacks" | "protocolFees";
  /**
   * Nothing vests or is issued: the supply CoinMarketCap counts as not circulating is a treasury
   * (UNI: team and investor vesting ended in Sep 2024; SKY). The yearly ranking shows no unlocks.
   */
  noUnlocks?: true;
  /** A buybacks box right under the main box (ASTER: bought back vs burned), with its note. */
  buybackBox?: { note: Localized };
  /** Subtitle of the daily buybacks chart when the default (bought to burn) does not fit. */
  buybacksNote?: Localized;
  /** One line under the revenue section: what DefiLlama counts as fees and revenue for this token. */
  revenueNote?: Localized;
  /** Per-token names of the market cards (defaults: the generic DEX wording). */
  cardLabels?: Partial<Record<"volume24h" | "swapFees24h" | "protocolFees24h" | "coverage", Localized>>;
  burn: B;
  /** Names of the two parts of "total burned" (defaults: programmatic / one-time). */
  burnParts?: { programmatic: Localized; oneTime: Localized };
  unlocks?: UnlockConfig;
  sections: Record<SectionKey, boolean>;
  /** Hero text under the headline (defaults to the generic `hero.subtitle`). */
  heroSubtitle?: Localized;
  /** One-line hero sentence about the burn mechanism. */
  description: Localized;
  /** 2–3 lines shown under the burn history chart. */
  mechanism: Localized;
  milestones: Milestone[];
}
