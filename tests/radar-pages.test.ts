import assert from "node:assert/strict";
import { test } from "node:test";
import { assignSlugs, historyStats, peersOf, slugOf } from "../src/lib/radar-pages";

test("slugs are lowercase and URL-safe", () => {
  assert.equal(slugOf("UNI"), "uni");
  assert.equal(slugOf("BRK.B"), "brk-b");
  assert.equal(slugOf("$WIF"), "wif");
});

test("a shared symbol falls back to the id for both assets", () => {
  const slugs = assignSlugs([
    { id: "uniswap", symbol: "UNI" },
    { id: "other-uni", symbol: "UNI" },
    { id: "lido-dao", symbol: "LDO" },
  ]);
  assert.equal(slugs.get("lido-dao"), "ldo");
  assert.equal(slugs.get("uniswap"), "uniswap");
  assert.equal(slugs.get("other-uni"), "other-uni");
});

test("history counts days HOT and near and the last day listed", () => {
  const h = [
    { date: "2026-12-12", hot: ["a"], near: [] },
    { date: "2026-12-13", hot: [], near: ["a"] },
    { date: "2026-12-14", hot: ["b"], near: [] },
  ];
  assert.deepEqual(historyStats(h, "a"), { days: 3, since: "2026-12-12", hot: 1, near: 1, lastListed: "2026-12-13" });
  assert.equal(historyStats(h, "c").lastListed, null);
});

test("peers: the sector when it has others, else the closest scores; the asset is always in", () => {
  const rows = [
    { id: "a", s: "x", valuationScore: 10 },
    { id: "b", s: "x", valuationScore: 50 },
    { id: "c", s: "x", valuationScore: 90 },
    { id: "d", s: "y", valuationScore: 45 },
  ];
  const sector = peersOf(rows[1], rows, (r) => r.s === "x");
  assert.equal(sector.bySector, true);
  assert.deepEqual(sector.rows.map((r) => r.id), ["a", "b", "c"]);
  const alone = peersOf(rows[3], rows, (r) => r.s === "y", 2);
  assert.equal(alone.bySector, false);
  assert.ok(alone.rows.some((r) => r.id === "d"));
  assert.equal(alone.rows.length, 2);
});
