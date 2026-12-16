/**
 * Settings of each chain the whale tracker reads, shared by the trackers (scripts/fetch-whales-*.ts) and the daily
 * snapshots (scripts/whales-daily.ts). Contracts, symbols and decimals were checked on-chain and CoinMarketCap ids
 * with a real call; sources in docs/DATA_SOURCES.md ("Seguimiento de ballenas").
 */
import { optionalEnv } from "./env";
import type { EvmWhaleConfig } from "./whales-evm";

/** Ethereum (phase W1): ERC-20 logs on PublicNode (600 blocks ≈ 2 h fit in one request), native ETH on Alchemy. */
export const ETH_WHALES: EvmWhaleConfig = {
  chain: "eth",
  alchemyHost: "eth-mainnet.g.alchemy.com",
  publicNodeUrl: "https://ethereum-rpc.publicnode.com",
  native: { asset: "ETH", cmcId: 1027, enabled: true },
  // symbol(), decimals() checked on 2026-12-15.
  tokens: [
    { asset: "USDT", address: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6, cmcId: 825 },
    { asset: "USDC", address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6, cmcId: 3408 },
    { asset: "DAI", address: "0x6b175474e89094c44da98b954eedeac495271d0f", decimals: 18, cmcId: 4943 },
    { asset: "WETH", address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", decimals: 18, cmcId: 1027 },
    { asset: "WBTC", address: "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599", decimals: 8, cmcId: 3717 },
    { asset: "UNI", address: "0x1f9840a85d5af5bf1d1762f925bdaddc4201f984", decimals: 18, cmcId: 7083 },
    { asset: "LINK", address: "0x514910771af9ca656af840dff83e8264ecf986ca", decimals: 18, cmcId: 1975 },
  ],
  maxBlocks: 1_800,
  firstBlocks: 600,
  confirmations: 3,
  logChunk: 600,
  alchemyTokenFallback: true,
};

/**
 * BNB Chain (phase W2): a block every ≈0.45 s, so 2 hours are ≈16,000 blocks and ≈1.2M token transfers, read on
 * PublicNode. Native BNB can only be read on Alchemy (≈24,000 CU a run, ≈9M CU a month), so it is off unless
 * WHALES_BSC_NATIVE=1; large BNB moves still show up as WBNB.
 */
export const BSC_WHALES: EvmWhaleConfig = {
  chain: "bsc",
  alchemyHost: "bnb-mainnet.g.alchemy.com",
  publicNodeUrl: "https://bsc-rpc.publicnode.com",
  native: { asset: "BNB", cmcId: 1839, enabled: optionalEnv("WHALES_BSC_NATIVE") === "1" },
  // symbol(), decimals() checked on 2026-12-16.
  tokens: [
    { asset: "USDT", address: "0x55d398326f99059ff775485246999027b3197955", decimals: 18, cmcId: 825 },
    { asset: "USDC", address: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", decimals: 18, cmcId: 3408 },
    { asset: "FDUSD", address: "0xc5f0f7b66764f6ec8c8dff7ba683102295e16409", decimals: 18, cmcId: 26081 },
    { asset: "WBNB", address: "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c", decimals: 18, cmcId: 1839 },
    { asset: "BTCB", address: "0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c", decimals: 18, cmcId: 4023 },
    { asset: "ETH", address: "0x2170ed0880ac9a755fd29b2688956bd959f933f8", decimals: 18, cmcId: 1027 },
    { asset: "CAKE", address: "0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82", decimals: 18, cmcId: 7186 },
    { asset: "ASTER", address: "0x000ae314e2a2172a039b26378814c252734f556a", decimals: 18, cmcId: 36341 },
  ],
  maxBlocks: 24_000,
  firstBlocks: 16_000,
  confirmations: 15,
  logChunk: 2_000,
  alchemyTokenFallback: false,
};

/** Solana (phase W3): mints checked with getTokenSupply (6 decimals each) on 2026-12-16. */
export const SOL_CMC_ID = 5426;
export const SOL_TOKENS = [
  { asset: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", cmcId: 3408 },
  { asset: "USDT", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", cmcId: 825 },
  { asset: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", cmcId: 29210 },
  { asset: "PUMP", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", cmcId: 36507 },
] as const;

/** Bitcoin: CoinMarketCap id checked with a real call on 2026-12-16. */
export const BTC_CMC_ID = 1;
