/**
 * Weekly accumulation from the kept moves (the last 7 days of moves of $1M or more). For each whale wallet (not an
 * exchange, not a contract, not the zero or burn address) and each asset: what it received minus what it sent, in
 * tokens and in dollars at the time of each move. Wrapped coins count as their coin. Receiving is not always buying,
 * so the page calls it "possible accumulation". Stablecoins are counted apart: holding more dollars is not buying a
 * coin.
 */
import type { Move, WhaleChain } from "./whales";
import { SAME_ASSET, STABLECOINS } from "./whales-accumulation";

/** Net received by one wallet below this (in dollars) is not listed. */
export const WEEKLY_MIN_USD = 1_000_000;

const NOT_A_WALLET = new Set([
  "0x0000000000000000000000000000000000000000",
  "0x000000000000000000000000000000000000dead",
  "11111111111111111111111111111111",
]);

export interface WeeklyAsset {
  asset: string;
  amount: number;
  usd: number;
}

export interface WeeklyWallet {
  chain: WhaleChain;
  address: string;
  /** Net received of non-stablecoin assets, in dollars. */
  usd: number;
  /** Non-stablecoin assets with a net gain, largest first. */
  assets: WeeklyAsset[];
  /** Part of what it received that came straight from an exchange, in dollars. */
  fromExchangeUsd: number;
}

/** One coin summed over the listed whale wallets (those that accumulated US$1M or more). */
export interface WeeklyCoin extends WeeklyAsset {
  /** Listed whale wallets with a net gain of this coin. */
  wallets: number;
}

export interface Weekly {
  from: string | null;
  to: string | null;
  wallets: WeeklyWallet[];
  coins: WeeklyCoin[];
  /** Net stablecoins gathered by whale wallets, in dollars (positive) or spent (negative). */
  stablesUsd: number;
}

const base = (asset: string) => SAME_ASSET[asset] ?? asset;

function isWallet(m: Move, side: "from" | "to"): boolean {
  const address = side === "from" ? m.from : m.to;
  const exchange = side === "from" ? m.fromExchange : m.toExchange;
  const contract = side === "from" ? m.fromContract : m.toContract;
  return !exchange && !contract && !NOT_A_WALLET.has(address.toLowerCase());
}

export function weeklyAccumulation(moves: Move[], since: number): Weekly {
  const week = moves.filter((m) => Date.parse(m.time) >= since);
  type Acc = { chain: WhaleChain; address: string; assets: Map<string, { amount: number; usd: number }>; fromExchangeUsd: number };
  const byWallet = new Map<string, Acc>();
  const touch = (m: Move, address: string) => {
    const key = `${m.chain}:${address}`;
    let a = byWallet.get(key);
    if (!a) byWallet.set(key, (a = { chain: m.chain, address, assets: new Map(), fromExchangeUsd: 0 }));
    return a;
  };
  const add = (a: Acc, asset: string, amount: number, usd: number) => {
    const x = a.assets.get(asset) ?? { amount: 0, usd: 0 };
    x.amount += amount;
    x.usd += usd;
    a.assets.set(asset, x);
  };
  for (const m of week) {
    if (m.from === m.to) continue;
    const asset = base(m.asset);
    // On Bitcoin a payment usually sends the change to a new address of the same owner, which looks like a wallet
    // receiving coins: only what comes straight out of an exchange counts there as accumulating.
    if (isWallet(m, "to") && (m.chain !== "btc" || m.fromExchange)) {
      const a = touch(m, m.to);
      add(a, asset, m.amount, m.usd);
      if (m.fromExchange && !STABLECOINS.has(asset)) a.fromExchangeUsd += m.usd;
    }
    if (isWallet(m, "from")) add(touch(m, m.from), asset, -m.amount, -m.usd);
  }

  const wallets: WeeklyWallet[] = [];
  const coins = new Map<string, WeeklyCoin>();
  let stablesUsd = 0;
  for (const a of byWallet.values()) {
    const gains: WeeklyAsset[] = [];
    for (const [asset, x] of a.assets) {
      if (STABLECOINS.has(asset)) {
        stablesUsd += x.usd;
        continue;
      }
      if (x.usd <= 0 || x.amount <= 0) continue;
      gains.push({ asset, amount: x.amount, usd: x.usd });
    }
    const usd = gains.reduce((s, g) => s + g.usd, 0);
    if (usd >= WEEKLY_MIN_USD) {
      gains.sort((x, y) => y.usd - x.usd);
      for (const g of gains) {
        const c = coins.get(g.asset) ?? { asset: g.asset, amount: 0, usd: 0, wallets: 0 };
        c.amount += g.amount;
        c.usd += g.usd;
        c.wallets += 1;
        coins.set(g.asset, c);
      }
      wallets.push({ chain: a.chain, address: a.address, usd, assets: gains, fromExchangeUsd: Math.min(a.fromExchangeUsd, usd) });
    }
  }
  wallets.sort((x, y) => y.usd - x.usd);
  const times = week.map((m) => m.time).sort();
  return {
    from: times[0] ?? null,
    to: times[times.length - 1] ?? null,
    wallets,
    coins: [...coins.values()].sort((x, y) => y.usd - x.usd),
    stablesUsd,
  };
}
