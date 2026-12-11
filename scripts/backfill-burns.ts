/**
 * Full burn history: indexes from the token's `startBlock` to the latest finalized block and
 * replaces burn_events.json / burns_daily.json / indexer_state.json. Run once, locally.
 *
 * Run: npm run backfill [-- <tokenId>]
 */
import { runBurnIndexer } from "./lib/burns/run";

runBurnIndexer(process.argv[2] ?? "uni", "backfill").catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
