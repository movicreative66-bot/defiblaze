/**
 * Whale moves on Ethereum (phase W1). Tracker: scripts/lib/whales-evm.ts; chain settings and the
 * reasons behind them: scripts/lib/whales-chains.ts. Usage: npm run fetch:whales-eth
 */
import { ETH_WHALES } from "./lib/whales-chains";
import { runEvmWhales } from "./lib/whales-evm";

runEvmWhales(ETH_WHALES).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
