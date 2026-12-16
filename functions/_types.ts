import type { PremiumEnv } from "../src/lib/premium-server";

/** The part of a Cloudflare Pages Functions context these handlers use. */
export interface Ctx {
  request: Request;
  env: Partial<PremiumEnv>;
  waitUntil(promise: Promise<unknown>): void;
}

const REQUIRED: (keyof PremiumEnv)[] = [
  "PREMIUM",
  "NOWPAYMENTS_API_KEY",
  "NOWPAYMENTS_IPN_SECRET",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "TELEGRAM_BOT_USERNAME",
  "TELEGRAM_WEBHOOK_SECRET",
  "PREMIUM_SWEEP_SECRET",
];

/** Everything set in Cloudflare (Settings → Variables and Secrets, and the PREMIUM KV binding)? */
export function configured(env: Partial<PremiumEnv>): env is PremiumEnv {
  return REQUIRED.every((k) => Boolean(env[k]));
}
