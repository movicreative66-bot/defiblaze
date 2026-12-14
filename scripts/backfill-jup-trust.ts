/**
 * One-off backfill of the Litterbox Trust's daily JUP balance → data/<token>/trust_daily.json.
 *
 * Reads every signature of the trust's JUP token account, keeps the last successful one of each
 * UTC day, and takes that transaction's post-balance of the account (getTransaction, jsonParsed).
 * Days without a transaction keep the previous balance (the chart forward-fills). fetch-jup keeps
 * the file current afterwards with its daily reading.
 *
 * Run: node node_modules/tsx/dist/cli.mjs scripts/backfill-jup-trust.ts [jup]
 */
import { toDay } from "../src/lib/dates";
import { TrustDailySchema } from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { writeData } from "./lib/io";
import { loadEnv } from "./lib/env";
import { pickRpc, signaturesSince } from "./lib/solana";

interface ParsedTx {
  meta: { err: unknown; postTokenBalances: { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { uiAmountString: string } }[] } | null;
  transaction: { message: { accountKeys: { pubkey: string }[] } };
}

async function main() {
  loadEnv();
  const tokenId = process.argv[2] ?? "jup";
  const token = getToken(tokenId);
  if (!token || token.burn.indexer !== "spl-buyback-trust") throw new Error(`${tokenId} is not a buyback-trust token`);
  const { mint, trust } = token.burn;
  const rpc = await pickRpc();
  const accounts = await rpc.call<{ value: { pubkey: string }[] }>("getTokenAccountsByOwner", [trust, { mint }, { encoding: "jsonParsed" }]);
  const balances = new Map<string, number>();
  for (const { pubkey } of accounts.value) {
    const sigs = (await signaturesSince(rpc, pubkey, null, null)).filter((s) => !s.err && s.blockTime);
    const lastOfDay = new Map<string, string>();
    for (const s of sigs) lastOfDay.set(toDay(new Date(s.blockTime! * 1000)), s.signature); // oldest first → last wins
    console.log(`${pubkey}: ${sigs.length} txs on ${lastOfDay.size} days`);
    let done = 0;
    const days = [...lastOfDay.entries()];
    for (let i = 0; i < days.length; i += 4) {
      await Promise.all(
        days.slice(i, i + 4).map(async ([day, sig]) => {
          const tx = await rpc.call<ParsedTx>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
          const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
          const post = tx.meta?.postTokenBalances.find((b) => keys[b.accountIndex] === pubkey && b.mint === mint);
          const amount = post ? Number(post.uiTokenAmount.uiAmountString) : 0;
          balances.set(day, (balances.get(day) ?? 0) + amount);
          done++;
        }),
      );
      if (done % 100 < 4) console.log(`  ${done}/${days.length}`);
    }
  }
  const rows = [...balances].sort(([a], [b]) => a.localeCompare(b)).map(([date, trustBalance]) => ({ date, trust: trustBalance }));
  writeData(tokenId, "trust_daily.json", TrustDailySchema, rows);
  console.log(`rows ${rows.length}: first ${JSON.stringify(rows[0])} last ${JSON.stringify(rows.at(-1))}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
