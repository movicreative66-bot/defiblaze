/**
 * Burn indexer adapter "erc20-transfer-to-burn" (SPEC §3, §7): reads the token's transfers to
 * the burn address(es) and attributes each one to the chain whose fees paid for it, following
 * the rules in the token config (`BurnAttribution`, see src/tokens/types.ts):
 *
 *   one-time burn tx                     → type "one_time"
 *   from = a chain's canonical L1 bridge  → that chain
 *   from = Wormhole NTT manager           → chain of the `emitterChainId` in the tx's
 *                                           `ReceivedMessage` event (transceiver)
 *   tx emits the Firepit `Released` event → the burn network itself (Ethereum)
 *   anything else                         → unattributed (not counted, kept for review)
 */
import { decodeAbiParameters, parseAbiItem, toEventSelector, type Hex } from "viem";
import { toDay } from "../../../src/lib/dates";
import type { BurnEvent, IndexerState } from "../../../src/lib/schemas";
import type { BurnConfig } from "../../../src/tokens/types";
import { burnTransfers, receiptLogs, type BurnTransfer } from "../ethereum";

export const RELEASED_EVENT = parseAbiItem("event Released(uint256 indexed nonce, address indexed recipient, address[] assets)");
export const RECEIVED_MESSAGE_EVENT = parseAbiItem(
  "event ReceivedMessage(bytes32 digest, uint16 emitterChainId, bytes32 emitterAddress, uint64 sequence)",
);
const RELEASED_TOPIC = toEventSelector(RELEASED_EVENT);
const RECEIVED_MESSAGE_TOPIC = toEventSelector(RECEIVED_MESSAGE_EVENT);

const lc = (a: string) => a.toLowerCase();

type Unattributed = IndexerState["unattributed"][number];

export interface IndexResult {
  events: BurnEvent[];
  unattributed: Unattributed[];
  source: string;
}

/** Pure attribution step, given the receipt logs of the txs that need them (unit-tested). */
export function attribute(
  config: BurnConfig,
  transfers: BurnTransfer[],
  logsByTx: Map<string, { address: string; topics: readonly string[]; data: Hex }[]>,
): { events: BurnEvent[]; unattributed: Unattributed[] } {
  const oneTime = new Map(config.oneTimeBurns.map((b) => [lc(b.txHash), b]));
  const bridges = new Map<string, string>();
  const releasers = new Map<string, string>();
  const wormhole = new Map<string, { transceiver: string; byWormholeId: Map<number, string> }>();
  for (const c of config.chains) {
    const a = c.attribution;
    if (a.kind === "l1-bridge") bridges.set(lc(a.bridge), c.chain);
    else if (a.kind === "releaser-event") releasers.set(lc(a.releaser), c.chain);
    else {
      const w = wormhole.get(lc(a.manager)) ?? { transceiver: lc(a.transceiver), byWormholeId: new Map() };
      w.byWormholeId.set(a.wormholeChainId, c.chain);
      wormhole.set(lc(a.manager), w);
    }
  }

  const events: BurnEvent[] = [];
  const unattributed: Unattributed[] = [];
  for (const t of transfers) {
    const date = toDay(new Date(t.timestamp * 1000));
    const base = { id: t.id, block: t.block, date, amountRaw: t.amountRaw.toString() };
    const ot = oneTime.get(lc(t.txHash));
    if (ot && lc(ot.from) === lc(t.from)) {
      events.push({ ...base, chain: ot.chain, type: "one_time" });
      continue;
    }
    let chain: string | undefined = bridges.get(lc(t.from));
    const logs = logsByTx.get(lc(t.txHash)) ?? [];
    const w = wormhole.get(lc(t.from));
    if (!chain && w) {
      for (const l of logs) {
        if (lc(l.address) !== w.transceiver || l.topics[0] !== RECEIVED_MESSAGE_TOPIC) continue;
        const [, emitterChainId] = decodeAbiParameters(RECEIVED_MESSAGE_EVENT.inputs, l.data);
        chain = w.byWormholeId.get(Number(emitterChainId));
        if (chain) break;
      }
    }
    if (!chain && !w) {
      const releaser = logs.find((l) => releasers.has(lc(l.address)) && l.topics[0] === RELEASED_TOPIC);
      if (releaser) chain = releasers.get(lc(releaser.address));
    }
    if (chain) events.push({ ...base, chain, type: "programmatic" });
    else unattributed.push({ ...base, from: t.from });
  }
  return { events, unattributed };
}

/** Txs whose attribution needs the receipt (everything that is not a bridge or the one-time burn). */
function needsReceipt(config: BurnConfig, t: BurnTransfer): boolean {
  if (config.oneTimeBurns.some((b) => lc(b.txHash) === lc(t.txHash))) return false;
  return !config.chains.some((c) => c.attribution.kind === "l1-bridge" && lc(c.attribution.bridge) === lc(t.from));
}

export async function indexBurns(config: BurnConfig, fromBlock: number, toBlock: number): Promise<IndexResult> {
  const transfers: BurnTransfer[] = [];
  let source = "";
  for (const burnAddress of config.burnAddresses) {
    const r = await burnTransfers(config.tokenAddress, burnAddress, fromBlock, toBlock);
    transfers.push(...r.transfers);
    source = r.source;
  }

  const txs = [...new Set(transfers.filter((t) => needsReceipt(config, t)).map((t) => t.txHash))];
  const logsByTx = new Map<string, { address: string; topics: readonly string[]; data: Hex }[]>();
  const CONCURRENCY = 5;
  for (let i = 0; i < txs.length; i += CONCURRENCY) {
    const batch = txs.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map((h) => receiptLogs(h)));
    batch.forEach((h, j) =>
      logsByTx.set(
        lc(h),
        results[j].map((l) => ({ address: l.address, topics: l.topics, data: l.data })),
      ),
    );
  }

  return { ...attribute(config, transfers, logsByTx), source };
}
