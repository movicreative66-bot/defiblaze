/**
 * Whale moves on Hyperliquid (HyperEVM) (phase W7). Tracker: scripts/lib/whales-evm.ts; chain settings and the
 * reasons behind them: scripts/lib/whales-chains.ts. Usage: npm run fetch:whales-hype
 */
import { HYPE_WHALES } from "./lib/whales-chains";
import { runEvmWhales } from "./lib/whales-evm";

runEvmWhales(HYPE_WHALES).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
