import assert from "node:assert/strict";
import { test } from "node:test";
import { hotWithin, movesWithin, percentileRank, sectorForSic, statusFor, valuationFor } from "../src/lib/opportunities";

test("status counts missing bases", () => {
  assert.equal(statusFor({ revenue: true, burn: true, supply: true, cheap: true }), "hot");
  assert.equal(statusFor({ revenue: true, burn: true, supply: false, cheap: true }), "near");
  assert.equal(statusFor({ revenue: true, burn: false, supply: false, cheap: true }), "watch");
  assert.equal(statusFor({ revenue: false, burn: false, supply: false, cheap: true }), "none");
});

test("percentile rank: lowest is 0, highest is 100, ties share the middle", () => {
  const values = [1, 2, 3, 4, 5];
  assert.equal(percentileRank(1, values), 0);
  assert.equal(percentileRank(5, values), 100);
  assert.equal(percentileRank(3, values), 50);
  assert.equal(percentileRank(2, [2, 2, 9]), 25);
});

test("valuation labels by score", () => {
  assert.equal(valuationFor(10), "veryUnder");
  assert.equal(valuationFor(30), "under");
  assert.equal(valuationFor(50), "fair");
  assert.equal(valuationFor(80), "expensive");
  assert.equal(valuationFor(null), null);
});

test("HOT of the week counts days, moves compare against the start of the window", () => {
  const history = [
    { date: "2026-12-01", hot: ["a", "b"], near: [] },
    { date: "2026-12-02", hot: ["a"], near: [] },
    { date: "2026-12-03", hot: ["a", "c"], near: [] },
  ];
  assert.deepEqual(hotWithin(history, 7), [
    { id: "a", days: 3 },
    { id: "b", days: 1 },
    { id: "c", days: 1 },
  ]);
  assert.deepEqual(movesWithin(history, 7), { entered: ["c"], left: ["b"] });
});

test("listed moves follow HOT and near together", () => {
  const history = [
    { date: "2026-12-01", hot: ["a"], near: ["b"] },
    { date: "2026-12-02", hot: ["b"], near: ["c"] },
  ];
  // a left the list, c entered it; b moved from near to HOT, so it stayed listed.
  assert.deepEqual(movesWithin(history, 7, "listed"), { entered: ["c"], left: ["a"] });
});

test("sectorForSic: SEC SIC codes map to broad sectors; finance is left out", () => {
  assert.equal(sectorForSic(3571), "tech"); // Apple
  assert.equal(sectorForSic(7372), "tech"); // software
  assert.equal(sectorForSic(2834), "health"); // pharma
  assert.equal(sectorForSic(1311), "energy"); // oil & gas
  assert.equal(sectorForSic(2080), "staples"); // beverages
  assert.equal(sectorForSic(3711), "consumer"); // cars
  assert.equal(sectorForSic(4813), "communication"); // telecom
  assert.equal(sectorForSic(6021), null); // banks
  assert.equal(sectorForSic(6798), null); // REITs
  assert.equal(statusFor({ profit: true, shareholder: true, debt: false, cheap: true }), "near");
});
