/**
 * Aggregates and projection → data/<token>/kpis.json (SPEC §4), from the files written by
 * fetch-market and the burn indexer.
 *
 * Run: npm run build:kpis [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import { buildKpis } from "../src/lib/metrics";
import {
  BurnsDailySchema,
  HyperliquidStateSchema,
  SolanaStateSchema,
  EthStateSchema,
  BnbStateSchema,
  IndexerStateSchema,
  KpisSchema,
  MarketSchema,
  PriceDailySchema,
  ProtocolDailySchema,
  SolStateSchema,
  JupStateSchema,
  AsterStateSchema,
  SkyStateSchema,
} from "../src/lib/schemas";
import { readData, writeData } from "./lib/io";
import { z } from "zod";
import { IsoDate } from "../src/lib/schemas";

const MeasuredRangeSchema = z.object({ measuredFrom: IsoDate, coveredThrough: IsoDate.nullable() });

function main() {
  const tokenId = process.argv[2] ?? "uni";
  const need = <T>(v: T | null, file: string): T => {
    if (v === null) throw new Error(`Missing data/${tokenId}/${file}`);
    return v;
  };
  const burns = need(readData(tokenId, "burns_daily.json", BurnsDailySchema), "burns_daily.json");
  const protocol = need(readData(tokenId, "protocol_daily.json", ProtocolDailySchema), "protocol_daily.json");
  const prices = need(readData(tokenId, "price_daily.json", PriceDailySchema), "price_daily.json");
  const market = need(readData(tokenId, "market.json", MarketSchema), "market.json");
  const state = readData(tokenId, "indexer_state.json", IndexerStateSchema);
  const hlState = readData(tokenId, "hyperliquid_state.json", HyperliquidStateSchema);
  const solState = readData(tokenId, "solana_state.json", SolanaStateSchema);
  const ethState = readData(tokenId, "eth_state.json", EthStateSchema);
  const bnbState = readData(tokenId, "bnb_state.json", BnbStateSchema);
  // CAKE: the mint/burn reader keeps the same two fields.
  const solFeeState = readData(tokenId, "sol_state.json", SolStateSchema);
  const cakeState =
    readData(tokenId, "cake_state.json", MeasuredRangeSchema) ??
    readData(tokenId, "reserve_state.json", MeasuredRangeSchema) ??
    readData(tokenId, "jup_state.json", JupStateSchema) ??
    readData(tokenId, "aster_state.json", AsterStateSchema) ??
    readData(tokenId, "sky_state.json", SkyStateSchema);

  // Last day the burn data fully covers: for the Ethereum indexer, the day before the day of its
  // last block; for Hyperliquid, the last day its fill reads closed.
  const asOfDay = state
    ? addDays(toDay(new Date(state.lastBlockTimestamp)), -1)
    : hlState
      ? hlState.coveredThrough
      : solState?.coveredThrough
        ? solState.coveredThrough
        : ethState?.coveredThrough
          ? ethState.coveredThrough
          : bnbState?.coveredThrough
            ? bnbState.coveredThrough
            : cakeState?.coveredThrough
              ? cakeState.coveredThrough
              : solFeeState?.coveredThrough
                ? solFeeState.coveredThrough
                : undefined;
  const measuredFrom = hlState?.measuredFrom ?? solState?.measuredFrom ?? ethState?.measuredFrom ?? bnbState?.measuredFrom ?? cakeState?.measuredFrom;
  const kpis = buildKpis({ now: new Date(), burns, protocol, prices, market, asOfDay, measuredFrom });
  writeData(tokenId, "kpis.json", KpisSchema, kpis);
  const b = kpis.burn;
  console.log(
    JSON.stringify({
      asOfDay: kpis.asOfDay,
      lastDay: Math.round(b.lastDay.amount),
      ytd: Math.round(b.ytd.amount),
      total: Math.round(b.total.amount),
      programmatic: Math.round(b.total.programmatic),
      projection: Math.round(b.projection.amount),
      projectionPctCirc: b.projection.pctOfCirculating?.toFixed(2),
      coverage30d: kpis.coverage30d.value?.toFixed(4),
    }),
  );
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
