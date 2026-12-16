/**
 * Whale moves on BNB Chain (phase W2). Tracker: scripts/lib/whales-evm.ts.
 *
 * A block every ≈0.45 s: 2 hours are ≈16,000 blocks and ≈1.2M token transfers (USDT alone ≈870,000, read on
 * PublicNode in ≈2.5 min). Native BNB can only be read on Alchemy and would cost ≈24,000 CU per run (≈9M CU a month,
 * a third of the Free plan), so it is off unless WHALES_BSC_NATIVE=1; large BNB moves still show up as WBNB.
 * Customer deposit addresses of Binance on BNB Chain come from the robot's cache (scripts/fetch-exchange-wallets.ts).
 * Usage: npm run fetch:whales-bsc
 */
import { optionalEnv } from "./lib/env";
import { runEvmWhales } from "./lib/whales-evm";

runEvmWhales({
  chain: "bsc",
  alchemyHost: "bnb-mainnet.g.alchemy.com",
  publicNodeUrl: "https://bsc-rpc.publicnode.com",
  native: { asset: "BNB", cmcId: 1839, enabled: optionalEnv("WHALES_BSC_NATIVE") === "1" },
  // Contracts, symbols and decimals checked on-chain (symbol(), decimals()) on 2026-12-16; CMC ids with a real call.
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
}).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
