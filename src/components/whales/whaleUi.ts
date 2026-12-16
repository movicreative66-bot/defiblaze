/**
 * Display helpers shared by the whale portal's components: chain names and colors, block-explorer links (links
 * only: no explorer API is used) and short addresses.
 */
import type { MoveKind, Tier, WhaleChain } from "@/lib/whales";

export const CHAIN_META: Record<WhaleChain, { name: string; short: string; color: string; tx: string; address: string }> = {
  eth: { name: "Ethereum", short: "ETH", color: "#8ea2ff", tx: "https://etherscan.io/tx/", address: "https://etherscan.io/address/" },
  bsc: { name: "BNB Chain", short: "BNB", color: "#f3ba2f", tx: "https://bscscan.com/tx/", address: "https://bscscan.com/address/" },
  btc: { name: "Bitcoin", short: "BTC", color: "#f7931a", tx: "https://mempool.space/tx/", address: "https://mempool.space/address/" },
  hype: { name: "Hyperliquid", short: "HYPE", color: "#97fce4", tx: "https://hyperevmscan.io/tx/", address: "https://hyperevmscan.io/address/" },
  xlm: { name: "Stellar", short: "XLM", color: "#c7d2fe", tx: "https://stellar.expert/explorer/public/tx/", address: "https://stellar.expert/explorer/public/account/" },
  sol: { name: "Solana", short: "SOL", color: "#14f195", tx: "https://solscan.io/tx/", address: "https://solscan.io/account/" },
};

/** Order the portal lists chains in. */
export const CHAIN_ORDER: WhaleChain[] = ["eth", "btc", "bsc", "sol", "hype", "xlm"];

export const KIND_STYLE: Record<MoveKind, string> = {
  exchangeIn: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  exchangeOut: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  exchangeToExchange: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  transfer: "border-border-strong bg-surface-2/60 text-[var(--body-strong)]",
  mint: "border-amber-300/30 bg-amber-300/10 text-amber-100",
  burn: "border-orange-400/30 bg-orange-400/10 text-orange-200",
};

export const TIER_STYLE: Record<Tier, string> = {
  institutional: "border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-200",
  megaWhale: "border-violet-400/40 bg-violet-400/10 text-violet-200",
  whale: "border-sky-400/40 bg-sky-400/10 text-sky-200",
  largeHolder: "border-border-strong bg-surface-2/60 text-[var(--body-strong)]",
};

export function shortAddress(a: string): string {
  return a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}
