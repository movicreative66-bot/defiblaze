/**
 * Incremental burn indexing: from the last processed block to the latest finalized block.
 * Runs daily in CI (00:30 UTC). Requires a previous `npm run backfill`.
 *
 * Run: npm run index:burns [-- <tokenId>]
 */
import { runBurnIndexer } from "./lib/burns/run";

runBurnIndexer(process.argv[2] ?? "uni", "incremental").catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
