/** Unit tests for the whale-tracking rules (classification, wallet tiers, noise filter) and the ZIP reader. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deflateRawSync } from "node:zlib";
import { solanaTxMoves, type SolParsedTx } from "../scripts/lib/whales-sol";
import { listZip, readZipEntry } from "../scripts/lib/zip";
import { ZERO_ADDRESS, classifyMove, isWhaleMove, tierOf } from "../src/lib/whales";

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";

describe("classifyMove", () => {
  it("labels mints and burns first", () => {
    assert.equal(classifyMove({ from: ZERO_ADDRESS, to: A, fromExchange: null, toExchange: "Binance" }), "mint");
    assert.equal(classifyMove({ from: A, to: ZERO_ADDRESS, fromExchange: "OKX", toExchange: null }), "burn");
  });
  it("tells exchange inflows, outflows and exchange-to-exchange apart", () => {
    assert.equal(classifyMove({ from: A, to: B, fromExchange: null, toExchange: "Binance" }), "exchangeIn");
    assert.equal(classifyMove({ from: A, to: B, fromExchange: "OKX", toExchange: null }), "exchangeOut");
    assert.equal(classifyMove({ from: A, to: B, fromExchange: "OKX", toExchange: "Binance" }), "exchangeToExchange");
    assert.equal(classifyMove({ from: A, to: B, fromExchange: null, toExchange: null }), "transfer");
  });
});

describe("tierOf", () => {
  it("uses the tracked-asset value bands", () => {
    assert.equal(tierOf(99_999), null);
    assert.equal(tierOf(100_000), "largeHolder");
    assert.equal(tierOf(1_000_000), "whale");
    assert.equal(tierOf(10_000_000), "megaWhale");
    assert.equal(tierOf(100_000_000), "institutional");
  });
});

describe("isWhaleMove", () => {
  it("drops contract-to-contract transfers only", () => {
    assert.equal(isWhaleMove({ kind: "transfer", fromContract: true, toContract: true }), false);
    assert.equal(isWhaleMove({ kind: "transfer", fromContract: true, toContract: false }), true);
    assert.equal(isWhaleMove({ kind: "exchangeIn", fromContract: true, toContract: true }), true);
  });
});

/** Builds a one-entry deflate ZIP (local header + central directory + end record). */
function makeZip(name: string, content: string): Buffer {
  const data = Buffer.from(content);
  const comp = deflateRawSync(data);
  const n = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(n.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(comp.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(n.length, 28);
  cd.writeUInt32LE(0, 42);
  const cdOffset = local.length + n.length + comp.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length + n.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, n, comp, cd, n, eocd]);
}

describe("zip reader", () => {
  it("lists and inflates an entry", () => {
    const zip = makeZip("x/PR01DEC26_HotCold.csv", "coin,network,address\nETH,ETH,0xAB\n");
    const [e] = listZip(zip);
    assert.equal(e.name, "x/PR01DEC26_HotCold.csv");
    assert.equal(readZipEntry(zip, e).toString(), "coin,network,address\nETH,ETH,0xAB\n");
  });
});

describe("solanaTxMoves", () => {
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const tx = (over: Partial<NonNullable<SolParsedTx["meta"]>>): SolParsedTx => ({
    slot: 1,
    blockTime: 1,
    transaction: { signatures: ["sig"], message: { accountKeys: [{ pubkey: "W1" }, { pubkey: "W2" }, { pubkey: "T1" }, { pubkey: "T2" }] } },
    meta: { err: null, preBalances: [0, 0, 0, 0], postBalances: [0, 0, 0, 0], ...over },
  });
  const bal = (accountIndex: number, owner: string, uiAmount: number) => ({ accountIndex, mint: USDC, owner, uiTokenAmount: { uiAmount } });
  const min = { SOL: 10_000, USDC: 1_000_000 };

  it("pairs a large token receiver with the owner that lost the most", () => {
    const out = solanaTxMoves(tx({ preTokenBalances: [bal(2, "W1", 5_000_000), bal(3, "W2", 0)], postTokenBalances: [bal(2, "W1", 2_000_000), bal(3, "W2", 3_000_000)] }), { [USDC]: "USDC" }, min);
    assert.deepEqual(out, [{ asset: "USDC", from: "W1", to: "W2", amount: 3_000_000 }]);
  });

  it("reads native SOL from the lamport balances and skips small or failed transfers", () => {
    const sol = tx({ preBalances: [30_000e9, 0, 0, 0], postBalances: [5_000e9, 25_000e9, 0, 0] });
    assert.deepEqual(solanaTxMoves(sol, {}, min), [{ asset: "SOL", from: "W1", to: "W2", amount: 25_000 }]);
    assert.deepEqual(solanaTxMoves(tx({ preBalances: [100e9, 0, 0, 0], postBalances: [0, 100e9, 0, 0] }), {}, min), []);
    assert.deepEqual(solanaTxMoves({ ...sol, meta: { ...sol.meta!, err: { InstructionError: [0, "x"] } } }, {}, min), []);
  });
});
