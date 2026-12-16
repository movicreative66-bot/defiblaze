/**
 * Solana whale moves from one parsed transaction (getTransaction, encoding jsonParsed). Solana transfers have no
 * event log, so the transaction's balance changes are compared: SOL from preBalances/postBalances, tokens from
 * preTokenBalances/postTokenBalances (which carry each token account's owner). For each asset, every owner that
 * gains at least `minAmount` is a receiver, paired with the owner that lost the most of that asset.
 */

export const SYSTEM_PROGRAM = "11111111111111111111111111111111";

export interface SolTokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { uiAmount: number | null };
}

export interface SolParsedTx {
  slot: number;
  blockTime: number | null;
  meta: {
    err: unknown;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: SolTokenBalance[];
    postTokenBalances?: SolTokenBalance[];
  } | null;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string }[] } };
}

export interface SolDelta {
  asset: string;
  from: string;
  to: string;
  amount: number;
}

/**
 * Large transfers in one transaction. `mints` maps tracked mint addresses to asset symbols; `minAmount` gives the
 * smallest amount kept for each asset (SOL included), so the caller turns its USD threshold into units.
 */
export function solanaTxMoves(tx: SolParsedTx, mints: Record<string, string>, minAmount: Record<string, number>): SolDelta[] {
  if (!tx.meta || tx.meta.err) return [];
  const change = new Map<string, Map<string, number>>(); // asset → owner → change
  const add = (asset: string, owner: string, d: number) => {
    if (!change.has(asset)) change.set(asset, new Map());
    const m = change.get(asset)!;
    m.set(owner, (m.get(owner) ?? 0) + d);
  };
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  tx.meta.preBalances.forEach((pre, i) => add("SOL", keys[i], (tx.meta!.postBalances[i] - pre) / 1e9));
  for (const [list, sign] of [[tx.meta.preTokenBalances ?? [], -1], [tx.meta.postTokenBalances ?? [], 1]] as const) {
    for (const b of list) {
      const asset = mints[b.mint];
      if (!asset || !b.owner) continue;
      add(asset, b.owner, sign * (b.uiTokenAmount.uiAmount ?? 0));
    }
  }
  const out: SolDelta[] = [];
  for (const [asset, byOwner] of change) {
    const min = minAmount[asset];
    if (min === undefined) continue;
    const rows = [...byOwner];
    const sender = rows.filter(([, d]) => d < 0).sort((a, b) => a[1] - b[1])[0];
    if (!sender) continue;
    for (const [owner, d] of rows) if (d >= min && owner !== sender[0]) out.push({ asset, from: sender[0], to: owner, amount: d });
  }
  return out;
}
