/**
 * Chain registry: display name and color. The same color is used in every chart (SPEC §6).
 *
 * Contrast: every color is ≥ 3:1 against `surface` (#111115). "Others" was lightened from
 * #5A5A66 to #707080 to reach that ratio.
 */
export interface ChainInfo {
  id: string;
  name: string;
  color: string;
}

export const OTHERS_ID = "others";

const REGISTRY: Record<string, Omit<ChainInfo, "id">> = {
  ethereum: { name: "Ethereum", color: "#7B8CF5" },
  base: { name: "Base", color: "#2F6BFF" },
  arbitrum: { name: "Arbitrum", color: "#2DA8F0" },
  optimism: { name: "Optimism", color: "#FF4D6D" },
  polygon: { name: "Polygon", color: "#9B6BFF" },
  bnb: { name: "BNB Chain", color: "#F3BA2F" },
  unichain: { name: "Unichain", color: "#FF4FB0" },
  robinhood: { name: "Robinhood Chain", color: "#C6F432" },
  celo: { name: "Celo", color: "#E8E25A" },
  arc: { name: "Arc", color: "#5ED3C3" },
  // Chains that only appear in volume data get neutral-ish tones that do not clash with the above.
  avalanche: { name: "Avalanche", color: "#B8C0CC" },
  worldchain: { name: "World Chain", color: "#8FD3A8" },
  zksync: { name: "ZKsync", color: "#D7A6FF" },
  blast: { name: "Blast", color: "#E0E37A" },
  zora: { name: "Zora", color: "#7FE0E0" },
  soneium: { name: "Soneium", color: "#F2A7C3" },
  hypercore: { name: "HyperCore", color: "#50D2C1" },
  solana: { name: "Solana", color: "#66FF99" },
  [OTHERS_ID]: { name: "Others", color: "#707080" },
};

/** DefiLlama chain names → our chain ids. Unlisted names are slugified by `chainIdFromDefillama`. */
const DEFILLAMA_CHAIN_IDS: Record<string, string> = {
  Ethereum: "ethereum",
  Base: "base",
  Arbitrum: "arbitrum",
  "OP Mainnet": "optimism",
  Optimism: "optimism",
  Polygon: "polygon",
  BSC: "bnb",
  Unichain: "unichain",
  "Robinhood Chain": "robinhood",
  Celo: "celo",
  Arc: "arc",
  Avalanche: "avalanche",
  "World Chain": "worldchain",
  "ZKsync Era": "zksync",
  Blast: "blast",
  Zora: "zora",
  Soneium: "soneium",
};

export function chainIdFromDefillama(name: string): string {
  return DEFILLAMA_CHAIN_IDS[name] ?? name.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

const FALLBACK_COLORS = ["#A0A8FF", "#9FE3C1", "#F5B7E0", "#C9D27A", "#8EC5FF"];

export function chainInfo(id: string): ChainInfo {
  const known = REGISTRY[id];
  if (known) return { id, ...known };
  // Deterministic fallback so an unknown chain keeps the same color across charts.
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1),
    color: FALLBACK_COLORS[hash % FALLBACK_COLORS.length],
  };
}

/**
 * Bottom-to-top order for stacked burn bars. Neighbors alternate hue families
 * (blue / pink / yellow / red / purple / green) so adjacent segments stay distinguishable.
 */
export const BURN_STACK_ORDER = [
  "ethereum",
  "unichain",
  "base",
  "bnb",
  "arbitrum",
  "optimism",
  "polygon",
  "robinhood",
  "arc",
  "celo",
  "worldchain",
  "zora",
  "soneium",
];

export function sortByStackOrder(ids: string[]): string[] {
  const rank = (id: string) => {
    const i = BURN_STACK_ORDER.indexOf(id);
    return i === -1 ? BURN_STACK_ORDER.length : i;
  };
  return [...ids].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
