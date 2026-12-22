import { bnb } from "./bnb";
import { cake } from "./cake";
import { eth } from "./eth";
import { hype } from "./hype";
import { jup } from "./jup";
import { aster } from "./aster";
import { sky } from "./sky";
import { syrup } from "./syrup";
import { link } from "./link";
import { pump } from "./pump";
import { sol } from "./sol";
import type { TokenConfig } from "./types";
import { uni } from "./uni";

/** Every token known to the site. Only `enabled` tokens get pages. */
export const TOKENS: TokenConfig[] = [uni, hype, pump, eth, sol, jup, aster, sky, syrup, bnb, cake, link];

export const DEFAULT_TOKEN_ID = "uni";

export function enabledTokens(): TokenConfig[] {
  return TOKENS.filter((t) => t.enabled);
}

export function getToken(id: string): TokenConfig | undefined {
  return TOKENS.find((t) => t.id === id && t.enabled);
}

export type { TokenConfig } from "./types";
