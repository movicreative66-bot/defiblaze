/** Unit tests for the burn attribution rules and the daily aggregation. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { encodeAbiParameters, pad, toEventSelector, type Hex } from "viem";
import { RECEIVED_MESSAGE_EVENT, RELEASED_EVENT, attribute } from "../scripts/lib/burns/erc20-transfer-to-burn";
import { dailyRows } from "../scripts/lib/burns/run";
import type { BurnTransfer } from "../scripts/lib/ethereum";
import { uni } from "../src/tokens/uni";

const UNIT = 10n ** 18n;
const FIREPIT = "0x0d5cd355e2abeb8fb1552f56c965b867346d6721";
const NTT_MANAGER = "0x6569925aac77d6b8bb085f31f9828ff80d5a0c44";
const TRANSCEIVER = "0x7597c40fd3df66b750c14ad4d90524e247499011";
const BASE_BRIDGE = "0x3154cf16ccdb4c6d922629664174b904d80f2c35";
const TS_DEC_10 = Date.UTC(2026, 11, 10, 8) / 1000;

let n = 0;
function transfer(from: string, amount: bigint, txHash?: Hex): BurnTransfer {
  n++;
  const hash = txHash ?? (pad(`0x${n.toString(16)}`, { size: 32 }) as Hex);
  return { id: `${hash}:1`, txHash: hash, logIndex: 1, block: 26_600_000 + n, timestamp: TS_DEC_10, from: from as `0x${string}`, amountRaw: amount };
}

function receivedMessage(emitterChainId: number) {
  return {
    address: TRANSCEIVER,
    topics: [toEventSelector(RECEIVED_MESSAGE_EVENT)],
    data: encodeAbiParameters(RECEIVED_MESSAGE_EVENT.inputs, [pad("0x01", { size: 32 }), emitterChainId, pad("0x02", { size: 32 }), 7n]),
  };
}

describe("event selectors", () => {
  it("match the topics seen on-chain", () => {
    // Released: topic0 of the Firepit log in tx 0x103e62cd…b576 (block 24,118,659).
    assert.equal(toEventSelector(RELEASED_EVENT), "0x0143172ff1dd87f3691e870b3fb5616db820278d26d2d16c3e03330a240a6c38");
  });
});

describe("attribute", () => {
  it("marks the UNIfication treasury burn as one-time", () => {
    const ot = uni.burn.oneTimeBurns[0];
    const r = attribute(uni.burn, [transfer(ot.from, 100_000_000n * UNIT, ot.txHash)], new Map());
    assert.equal(r.events[0].type, "one_time");
    assert.equal(r.events[0].chain, "ethereum");
  });

  it("attributes canonical L1 bridge releases to their chain", () => {
    const r = attribute(uni.burn, [transfer(BASE_BRIDGE, 2000n * UNIT)], new Map());
    assert.deepEqual([r.events[0].chain, r.events[0].type], ["base", "programmatic"]);
  });

  it("attributes Wormhole NTT burns by emitterChainId", () => {
    const polygon = transfer(NTT_MANAGER, 4000n * UNIT);
    const bnb = transfer(NTT_MANAGER, 2000n * UNIT);
    const unknown = transfer(NTT_MANAGER, 2000n * UNIT);
    const logs = new Map([
      [polygon.txHash, [receivedMessage(5)]],
      [bnb.txHash, [receivedMessage(4)]],
      [unknown.txHash, [receivedMessage(999)]],
    ]);
    const r = attribute(uni.burn, [polygon, bnb, unknown], logs);
    assert.deepEqual(r.events.map((e) => e.chain), ["polygon", "bnb"]);
    assert.equal(r.unattributed.length, 1);
  });

  it("attributes burns whose tx emits the Firepit Released event to Ethereum", () => {
    const t = transfer("0x8a25d8c9fa8c7a726137f2d618d85cbc2c083f78", 4000n * UNIT);
    const logs = new Map([[t.txHash, [{ address: FIREPIT, topics: [toEventSelector(RELEASED_EVENT)], data: "0x" as Hex }]]]);
    assert.equal(attribute(uni.burn, [t], logs).events[0].chain, "ethereum");
  });

  it("leaves any other transfer to the burn address unattributed", () => {
    const r = attribute(uni.burn, [transfer("0x1111111111111111111111111111111111111111", 5n * UNIT)], new Map());
    assert.equal(r.events.length, 0);
    assert.equal(r.unattributed[0].date, "2026-12-10");
  });
});

describe("dailyRows", () => {
  it("groups by day, chain and type and sums exactly", () => {
    const events = [
      { id: "a", block: 1, date: "2026-12-10", chain: "base", type: "programmatic" as const, amountRaw: (2000n * UNIT + 1n).toString() },
      { id: "b", block: 2, date: "2026-12-10", chain: "base", type: "programmatic" as const, amountRaw: "123456789012345678" },
      { id: "c", block: 3, date: "2026-12-10", chain: "ethereum", type: "programmatic" as const, amountRaw: (4000n * UNIT).toString() },
    ];
    assert.deepEqual(dailyRows(events, 18), [
      { date: "2026-12-10", chain: "base", amount: 2000.123456, type: "programmatic" },
      { date: "2026-12-10", chain: "ethereum", amount: 4000, type: "programmatic" },
    ]);
  });
});
