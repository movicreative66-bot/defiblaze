/**
 * Whale moves on BNB Chain (phase W2). Tracker: scripts/lib/whales-evm.ts; chain settings and the
 * reasons behind them: scripts/lib/whales-chains.ts. Usage: npm run fetch:whales-bsc
 */
import { BSC_WHALES } from "./lib/whales-chains";
import { runEvmWhales } from "./lib/whales-evm";

runEvmWhales(BSC_WHALES).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
