/** Unit tests for the metric definitions of SPEC §4 (src/lib/metrics.ts). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  annualProjection,
  buildKpis,
  coverageOverWindow,
  lastDayBurn,
  pctChange,
  totalBurn,
  ytdBurn,
} from "../src/lib/metrics";
import type { BurnRow, Market, ProtocolDailyRow } from "../src/lib/schemas";

const p = (date: string, chain: string, amount: number): BurnRow => ({ date, chain, amount, type: "programmatic" });
const oneTime = (date: string, amount: number): BurnRow => ({ date, chain: "ethereum", amount, type: "one_time" });

describe("pctChange", () => {
  it("computes the relative change in percent", () => {
    assert.equal(pctChange(110, 100), 10);
    assert.equal(pctChange(50, 100), -50);
  });
  it("is null without a usable previous value", () => {
    assert.equal(pctChange(10, 0), null);
    assert.equal(pctChange(10, null), null);
    assert.equal(pctChange(null, 10), null);
  });
});

describe("Último día quemado", () => {
  const burns = [p("2026-12-09", "base", 60), p("2026-12-09", "ethereum", 40), p("2026-12-10", "base", 150), oneTime("2026-12-10", 1e6)];
  it("sums programmatic burns of the day across chains and ignores one-time burns", () => {
    const r = lastDayBurn(burns, "2026-12-10");
    assert.equal(r.amount, 150);
    assert.equal(r.previous, 100);
    assert.deepEqual(r.change, { pct: 50, period: "1d" });
  });
  it("is 0 on a day with no recorded burn", () => {
    assert.equal(lastDayBurn(burns, "2026-12-11").amount, 0);
  });
});

describe("YTD quemado", () => {
  it("counts programmatic burns from Jan 1 (UTC) through the day, excluding the prior year and one-time burns", () => {
    const burns = [p("2025-12-31", "ethereum", 999), oneTime("2026-01-01", 1e6), p("2026-01-01", "base", 10), p("2026-06-30", "base", 5), p("2026-12-11", "base", 7)];
    assert.deepEqual(ytdBurn(burns, "2026-12-10"), { year: 2026, amount: 15 });
  });
});

describe("Total quemado", () => {
  it("adds programmatic and one-time burns up to the day, with the breakdown", () => {
    const burns = [oneTime("2025-12-27", 100_000_000), p("2025-12-29", "ethereum", 4000), p("2026-12-10", "base", 2000), p("2026-12-11", "base", 2000)];
    assert.deepEqual(totalBurn(burns, "2026-12-10"), { programmatic: 6000, oneTime: 100_000_000, total: 100_006_000 });
  });
});

describe("Proyección anual", () => {
  it("is (sum of the last 30 full days ÷ 30) × 365, compared with the prior 30 days", () => {
    const burns: BurnRow[] = [];
    // Last 30 days (Nov 11 – Dec 10): 3,000 per day. Prior 30 days: 1,500 per day.
    for (let i = 0; i < 60; i++) {
      const d = new Date(Date.UTC(2026, 11, 10) - i * 86_400_000).toISOString().slice(0, 10);
      burns.push(p(d, "ethereum", i < 30 ? 3000 : 1500));
    }
    const r = annualProjection(burns, "2026-12-10");
    assert.equal(r.amount, 3000 * 365);
    assert.equal(r.previous, 1500 * 365);
    assert.deepEqual(r.change, { pct: 100, period: "30d" });
  });
  it("treats days without burns as 0 within the window", () => {
    const r = annualProjection([p("2026-12-10", "base", 30)], "2026-12-10");
    assert.equal(r.amount, (30 / 30) * 365);
  });
});

describe("Cobertura de tarifas", () => {
  it("is protocol fees ÷ swap fees over the same period", () => {
    const rows: ProtocolDailyRow[] = [
      { date: "2026-12-09", volume: null, swapFees: 1000, protocolFees: 100, tvl: null },
      { date: "2026-12-10", volume: null, swapFees: 3000, protocolFees: 500, tvl: null },
      { date: "2026-12-11", volume: null, swapFees: 1e9, protocolFees: 0, tvl: null },
    ];
    assert.equal(coverageOverWindow(rows, "2026-12-09", "2026-12-10"), 600 / 4000);
    assert.equal(coverageOverWindow([], "2026-12-09", "2026-12-10"), null);
  });
});

describe("buildKpis", () => {
  const market: Market = {
    asOf: "2026-12-11T04:00:00.000Z",
    price: 4,
    priceChange24hPct: -5,
    marketCap: 2_400_000_000,
    marketCapChange24hPct: -5,
    circulatingSupply: 600_000_000,
    marketCapMethod: "cmc",
    volume24h: 1000,
    volume24hPrev: 800,
    swapFees24h: 100,
    swapFees24hPrev: 50,
    protocolFees24h: 10,
    protocolFees24hPrev: null,
    tvl: null,
  };
  const burns = [oneTime("2025-12-27", 100_000_000), p("2026-12-09", "base", 2000), p("2026-12-10", "base", 6000)];
  const prices = [{ date: "2026-12-10", price: 3.5 }];

  it("uses yesterday (UTC), the close price of that day and explicit change periods", () => {
    const k = buildKpis({ now: new Date("2026-12-11T04:00:00Z"), burns, protocol: [], prices, market });
    assert.equal(k.asOfDay, "2026-12-10");
    assert.equal(k.burn.lastDay.amount, 6000);
    assert.equal(k.burn.lastDay.usd, 6000 * 3.5);
    assert.equal(k.burn.lastDay.change.period, "1d");
    assert.equal(k.burn.total.amount, 100_008_000);
    assert.equal(k.burn.total.usd, 100_008_000 * 4);
    assert.equal(k.burn.projection.pctOfCirculating, ((8000 / 30) * 365 * 100) / 600_000_000);
    assert.equal(k.market.volume24h.change.pct, 25);
    assert.equal(k.market.protocolFees24h.change.pct, null);
  });

  it("never reports a day the indexer has not closed", () => {
    const k = buildKpis({ now: new Date("2026-12-11T04:00:00Z"), burns, protocol: [], prices, market, asOfDay: "2026-12-09" });
    assert.equal(k.asOfDay, "2026-12-09");
    assert.equal(k.burn.lastDay.amount, 2000);
  });
});
