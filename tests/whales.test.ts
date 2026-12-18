/** Unit tests for the whale-tracking rules (classification, wallet tiers, noise filter) and the ZIP reader. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deflateRawSync } from "node:zlib";
import { solanaTxMoves, type SolParsedTx } from "../scripts/lib/whales-sol";
import { listZip, readZipEntry } from "../scripts/lib/zip";
import { ZERO_ADDRESS, classifyMove, isWhaleMove, tierOf, type Move } from "../src/lib/whales";
import { compareSnapshots, exchangeFlows, movesSummary, snapshotBefore } from "../src/lib/whales-accumulation";
import { weeklyAccumulation } from "../src/lib/whales-weekly";
import { scanNativeBlocks } from "../scripts/lib/evm-block-scan";
import { decodeStrKey, encodeStrKey, parseTransfer, scText } from "../scripts/lib/stellar";
import { burnsMessage, esc, isAlert, pickAgentCompanies, signalOf, usd, whaleAlertsMessage, whaleDailyMessage } from "../scripts/lib/telegram";
import { parseCurrentEvents, pickNews, newsPageTitle } from "../scripts/lib/news";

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

describe("accumulation (phase W4)", () => {
  const price = (a: string) => ({ ETH: 2_000, USDC: 1, UNI: 10 })[a];
  const snap = (balances: { asset: string; amount: number }[]) => ({ balances });

  it("compares amounts at today's price and merges wrapped coins with their coin", () => {
    const r = compareSnapshots(snap([{ asset: "ETH", amount: 1_000 }]), snap([{ asset: "ETH", amount: 800 }, { asset: "WETH", amount: 400 }]), price);
    assert.equal(r.usd, 400_000);
    assert.equal(r.signal, "accumulating");
    assert.deepEqual(r.changes, [{ asset: "ETH", amount: 200, usd: 400_000 }]);
  });

  it("never reads more stablecoins as accumulation, and needs both $250K and 5% to signal", () => {
    assert.equal(compareSnapshots(snap([]), snap([{ asset: "USDC", amount: 50_000_000 }]), price).signal, "steady");
    // $300K out of $20M held (1.5%): too small a share.
    assert.equal(compareSnapshots(snap([{ asset: "ETH", amount: 10_000 }]), snap([{ asset: "ETH", amount: 9_850 }]), price).signal, "steady");
    assert.equal(compareSnapshots(snap([{ asset: "UNI", amount: 100_000 }]), snap([{ asset: "UNI", amount: 50_000 }]), price).signal, "distributing");
    assert.equal(compareSnapshots(null, snap([{ asset: "ETH", amount: 1 }]), price).signal, "steady");
  });

  it("picks the newest snapshot at least N days old", () => {
    const rows = [{ date: "2026-12-01" }, { date: "2026-12-08" }, { date: "2026-12-10" }];
    assert.equal(snapshotBefore(rows, "2026-12-16", 7)?.date, "2026-12-08");
    assert.equal(snapshotBefore(rows, "2026-12-16", 30), null);
  });

  const move = (o: Partial<Move>): Move => ({
    id: "x", chain: "eth", block: 1, time: "2026-12-16T01:00:00.000Z", tx: "t", asset: "USDT", amount: 2e6, usd: 2e6,
    from: "a", to: "b", fromExchange: null, toExchange: null, fromContract: false, toContract: false, kind: "transfer", ...o,
  });

  it("adds exchange flows per day and skips moves inside one exchange", () => {
    const f = exchangeFlows([move({ toExchange: "Binance" }), move({ fromExchange: "Binance", usd: 5e6 }), move({ fromExchange: "OKX", toExchange: "OKX" })]);
    assert.deepEqual(f, [{ date: "2026-12-16", chain: "eth", exchange: "Binance", asset: "USDT", inUsd: 2e6, outUsd: 5e6, inCount: 1, outCount: 1 }]);
  });

  it("counts a wallet's repeated moves to and from exchanges", () => {
    const r = movesSummary("w", [move({ from: "w", toExchange: "Binance" }), move({ from: "w", toExchange: "OKX" }), move({ to: "w", fromExchange: "OKX" }), move({ from: "w" })]);
    assert.deepEqual(r, { toExchange: 2, fromExchange: 1, other: 1, exchanges: ["Binance", "OKX"] });
  });
});

describe("weeklyAccumulation", () => {
  const move = (o: Partial<Move>): Move => ({
    id: "x", chain: "eth", block: 1, time: "2026-12-16T01:00:00.000Z", tx: "t", asset: "ETH", amount: 1000, usd: 3e6,
    from: "a", to: "b", fromExchange: null, toExchange: null, fromContract: false, toContract: false, kind: "transfer", ...o,
  });
  const since = Date.parse("2026-12-09T00:00:00.000Z");

  it("nets what each wallet received and sent, merging wrapped coins", () => {
    const w = weeklyAccumulation(
      [
        move({ from: "binance", to: "w1", fromExchange: "Binance", kind: "exchangeOut" }),
        move({ asset: "WETH", from: "w2", to: "w1", amount: 500, usd: 1.5e6 }),
        move({ from: "w1", to: "pool", toContract: true, amount: 200, usd: 0.6e6 }),
        move({ asset: "USDT", from: "okx", to: "w3", fromExchange: "OKX", amount: 5e6, usd: 5e6 }),
        move({ time: "2026-12-01T00:00:00.000Z", to: "w1", amount: 9e3, usd: 9e9 }),
      ],
      since,
    );
    assert.equal(w.wallets.length, 1);
    assert.equal(w.wallets[0].address, "w1");
    assert.deepEqual(w.wallets[0].assets, [{ asset: "ETH", amount: 1300, usd: 3.9e6 }]);
    assert.equal(w.wallets[0].fromExchangeUsd, 3e6);
    // Coins sum the listed wallets gains: only w1 (+1300 ETH).
    assert.deepEqual(w.coins, [{ asset: "ETH", amount: 1300, usd: 3.9e6, wallets: 1 }]);
    assert.equal(w.stablesUsd, 5e6);
    assert.equal(w.from, "2026-12-16T01:00:00.000Z");
  });

  it("leaves exchanges, contracts and the zero address out", () => {
    const w = weeklyAccumulation(
      [
        move({ from: "w1", to: "binance", toExchange: "Binance", kind: "exchangeIn" }),
        move({ from: "0x0000000000000000000000000000000000000000", to: "pool", toContract: true, kind: "mint" }),
      ],
      since,
    );
    assert.deepEqual(w.wallets, []);
    assert.deepEqual(w.coins, []);
  });
});

describe("scanNativeBlocks", () => {
  it("keeps native transfers over the minimum, retries throttled answers and moves the cursor", async () => {
    const real = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (_url: string, init: { body: string }) => {
      calls++;
      if (calls === 1) return new Response("slow down", { status: 429 });
      const asked = JSON.parse(init.body) as { id: number }[];
      const wei = (bnb: number) => "0x" + (BigInt(bnb) * 10n ** 18n).toString(16);
      return new Response(
        JSON.stringify(
          asked.map(({ id }) => ({
            id,
            result: {
              timestamp: "0x" + (1765843200 + id).toString(16),
              transactions: [
                { hash: `0xa${id}`, from: "0xAA", to: "0xBB", value: wei(id === 101 ? 5000 : 10), transactionIndex: "0x0" },
                { hash: `0xc${id}`, from: "0xAA", to: null, value: wei(9000), transactionIndex: "0x1" },
              ],
            },
          })),
        ),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      const r = await scanNativeBlocks({ url: "x", from: 100, to: 104, minAmount: 2000, timeLimitMs: 60_000, batch: 2, parallel: 2, userAgent: "t" });
      assert.equal(r.lastBlock, 104);
      assert.equal(r.blocksRead, 5);
      assert.equal(r.throttled, 1);
      assert.deepEqual(r.moves.map((m) => [m.block, m.amount, m.from, m.to]), [[101, 5000, "0xaa", "0xbb"]]);
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe("Stellar transfer events", () => {
  it("reads a real XLM transfer event (amount inside a map with to_muxed_id)", () => {
    const t = parseTransfer(
      ["AAAADwAAAAh0cmFuc2Zlcg==", "AAAAEgAAAAAAAAAAJyoWkkVvUTknlQcLiMDH0q+6TaqKUlFAg/uo+iCdnuk=", "AAAAEgAAAAAAAAAA95bqfoQYpYDKUyxz44VEwNqkM4kIkkTzsaxdGkF7pHM=", "AAAADgAAAAZuYXRpdmUAAA=="],
      "AAAAEQAAAAEAAAACAAAADwAAAAZhbW91bnQAAAAAAAoAAAAAAAAAAAAAAAAC+vCAAAAADwAAAAt0b19tdXhlZF9pZAAAAAAFAAAAAAAAPFo=",
    );
    assert.ok(t);
    assert.equal(t.amount, 50_000_000n);
    assert.match(t.from.address, /^G[A-Z2-7]{55}$/);
    assert.equal(t.from.contract, false);
    const d = decodeStrKey(t.to.address);
    assert.equal(encodeStrKey(d.version, d.payload), t.to.address);
    assert.equal(scText("symbol", "transfer"), "AAAADwAAAAh0cmFuc2Zlcg==");
    assert.equal(scText("string", "native"), "AAAADgAAAAZuYXRpdmUAAA==");
  });
  it("rejects a StrKey with a bad checksum and non-transfer events", () => {
    const good = encodeStrKey(6 << 3, Buffer.alloc(32, 7));
    assert.throws(() => decodeStrKey(good.slice(0, -1) + (good.endsWith("A") ? "B" : "A")));
    assert.equal(parseTransfer(["AAAADwAAAANmZWUA"], "AAAAAQ=="), null);
  });
});

describe("Telegram posts", () => {
  const move = (over: Partial<Move>): Move => ({
    id: "x", chain: "eth", block: 1, time: "2026-12-16T00:00:00.000Z", tx: "0xt", asset: "ETH", amount: 10_000, usd: 30e6,
    from: "0xa", to: "0xb", fromExchange: null, toExchange: null, fromContract: false, toContract: false, kind: "transfer", ...over,
  });
  it("alerts only big non-stablecoin moves, and no Bitcoin wallet-to-wallet change", () => {
    assert.equal(isAlert(move({})), true);
    assert.equal(isAlert(move({ usd: 20e6 })), false);
    assert.equal(isAlert(move({ asset: "USDT" })), false);
    assert.equal(isAlert(move({ chain: "btc", asset: "BTC" })), false);
    assert.equal(isAlert(move({ chain: "btc", asset: "BTC", usd: 6e6, kind: "exchangeIn", toExchange: "Binance" })), true);
    assert.equal(isAlert(move({ usd: 90e6, kind: "exchangeToExchange", fromExchange: "Binance", toExchange: "Binance" })), false);
  });
  it("formats dollars and escapes HTML", () => {
    assert.equal(usd(1_234_567), "$1.2M");
    assert.equal(usd(361_810_000_000), "$361.8B");
    assert.equal(usd(950_000), "$950K");
    assert.equal(esc("<a & b>"), "&lt;a &amp; b&gt;");
    const text = whaleAlertsMessage(Array.from({ length: 30 }, (_, i) => move({ id: String(i), asset: `T${i}`, usd: 30e6 + i })), 5) ?? "";
    assert.match(text, /…and 25 more coins/);
    assert.ok(text.length < 4_096);
  });
  it("groups alerts per coin with a signal and the average per wallet", () => {
    const out = (id: string, to: string) => move({ id, asset: "BTC", chain: "btc", amount: 100, usd: 10e6, kind: "exchangeOut", fromExchange: "Binance", from: "bc1ex", to });
    const text = whaleAlertsMessage([out("1", "a"), out("2", "b"), out("3", "c"), move({ id: "4", kind: "exchangeIn", toExchange: "OKX", usd: 8e6, amount: 2_000 })]) ?? "";
    assert.match(text, /WHALES ACCUMULATING · <b>BTC<\/b>/);
    assert.match(text, /3 wallets withdrew <b>300 BTC<\/b> \(\$30M\) from Binance/);
    assert.match(text, /≈ 100 BTC \(\$10M\) each/);
    assert.match(text, /WHALES SELLING · <b>ETH<\/b>/);
    assert.equal(signalOf(10, 10), "mixed");
    assert.equal(signalOf(0, 0), "moving");
  });
  it("recaps one day of exchange flows per coin", () => {
    const day = "2026-12-16";
    const text = whaleDailyMessage(day, [
      move({ id: "1", kind: "exchangeOut", fromExchange: "Binance", amount: 300, usd: 9e5 * 10 }),
      move({ id: "2", kind: "exchangeIn", toExchange: "OKX", amount: 100, usd: 3e6 }),
      move({ id: "3", kind: "exchangeIn", toExchange: "OKX", time: "2026-12-15T10:00:00.000Z" }),
    ]) ?? "";
    assert.match(text, /net accumulated <b>200 ETH<\/b> \(\$6M\)/);
    assert.equal(whaleDailyMessage("2026-12-01", [move({})]), null);
  });
  it("splits burns into a top 3 and the rest", () => {
    const row = (symbol: string, usdv: number) => ({ symbol, slug: symbol.toLowerCase(), label: "burn" as const, amount: 1, usd: usdv, changePct: null });
    const text = burnsMessage("2026-12-16", [row("A", 1e3), row("B", 5e6), row("C", 4e6), row("D", 3e6), row("E", 2e6)]) ?? "";
    assert.ok(text.indexOf("🥇") < text.indexOf("THE REST"));
    assert.match(text, /🥇 <a[^>]*><b>B<\/b>/);
    assert.match(text, /THE REST[\s\S]*<b>E<\/b>[\s\S]*<b>A<\/b>/);
  });
  it("shows different companies each day, least recently shown first", () => {
    const hot = ["A", "B", "C", "D"].map((id, i) => ({ id, valuationScore: i }));
    assert.deepEqual(pickAgentCompanies(hot, {}).map((c) => c.id), ["A", "B", "C"]);
    assert.deepEqual(pickAgentCompanies(hot, { A: "2026-12-16", B: "2026-12-16", C: "2026-12-16" }).map((c) => c.id), ["D", "A", "B"]);
  });
  it("reads Wikipedia's current events and picks one item per category", () => {
    assert.equal(newsPageTitle("2026-12-07"), "Portal:Current_events/2026_December_7");
    const wiki = [
      "'''Armed conflicts and attacks'''",
      "*[[War]]",
      "**[[Iran]] attacks at least eight [[tanker (ship)|tankers]] in a single day. [https://example.com/a (Al Jazeera)]",
      "'''Business and economy'''",
      "*''Asiana Airlines'' merges with [[Korean Air]] after its final flight. [https://example.com/b (Yonhap)]",
      "'''Sports'''",
      "*A team wins a cup final after extra time in the evening. [https://example.com/c (BBC)]",
    ].join("\n");
    const items = parseCurrentEvents(wiki);
    assert.equal(items.length, 3);
    const picked = pickNews(items);
    assert.deepEqual(picked.map((i) => i.category), ["Business and economy", "Armed conflicts and attacks"]);
    assert.equal(picked[0].text, "Asiana Airlines merges with Korean Air after its final flight.");
    assert.equal(picked[1].sourceName, "Al Jazeera");
  });
  it("counts Bitcoin as accumulated only when it comes out of an exchange", () => {
    const since = Date.parse("2026-12-10T00:00:00Z");
    const btc = (over: Partial<Move>) => move({ chain: "btc", asset: "BTC", amount: 100, usd: 9e6, ...over });
    const w = weeklyAccumulation([btc({ id: "1", to: "bc1change" }), btc({ id: "2", to: "bc1buyer", from: "bc1ex", fromExchange: "Binance", kind: "exchangeOut" })], since);
    assert.deepEqual(w.wallets.map((x) => x.address), ["bc1buyer"]);
  });
});

describe("RPC throttling", async () => {
  const { retryAfterMs } = await import("../scripts/lib/evm-rpc");
  it("reads Retry-After in seconds or as a date, capped at 60 s", () => {
    assert.equal(retryAfterMs("7"), 7000);
    assert.equal(retryAfterMs("600"), 60_000);
    assert.equal(retryAfterMs(null), null);
    assert.equal(retryAfterMs("soon"), null);
    const now = Date.parse("2026-12-17T05:00:00Z");
    assert.equal(retryAfterMs("Thu, 17 Dec 2026 05:00:10 GMT", now), 10_000);
  });
});

describe("OKX archive fallback", async () => {
  const { okxCandidates } = await import("../scripts/lib/okx");
  it("tries the newest listed archive, then its lower versions, then older ones", () => {
    assert.deepEqual(okxCandidates(["por_csv_2026110100_V1", "por_csv_2026120300_V2", "por_csv_2026120300_V2"]), [
      "por_csv_2026120300_V2",
      "por_csv_2026120300_V1",
      "por_csv_2026110100_V1",
    ]);
    assert.deepEqual(okxCandidates(["nope"]), []);
  });
});
