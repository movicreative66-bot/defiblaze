/**
 * Whale moves on Ethereum (phase W1). Tracker: scripts/lib/whales-evm.ts. ERC-20 logs on PublicNode (600 blocks,
 * ≈2 h, fit in one request), native ETH on Alchemy (≈5,900 CU per 2 h). Usage: npm run fetch:whales-eth
 */
import { runEvmWhales } from "./lib/whales-evm";

runEvmWhales({
  chain: "eth",
  alchemyHost: "eth-mainnet.g.alchemy.com",
  publicNodeUrl: "https://ethereum-rpc.publicnode.com",
  native: { asset: "ETH", cmcId: 1027, enabled: true },
  // Contracts, symbols and decimals checked on-chain (symbol(), decimals()) on 2026-12-15; CMC ids with a real call.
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
}).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
