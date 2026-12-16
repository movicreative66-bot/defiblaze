/**
 * Premium payments and channel access (phase P3). Runs on Cloudflare Pages Functions (functions/api/*) and in the tests,
 * so it only uses web APIs: fetch, crypto.subtle, TextEncoder.
 *
 * Flow:
 * 1. /api/checkout creates a NOWPayments invoice (POST /v1/invoice) for the price this user gets; order_id carries the
 *    locale, a random key and the Telegram username, so nothing is stored before someone pays.
 * 2. NOWPayments calls /api/ipn; the body is checked against the x-nowpayments-sig header (HMAC-SHA512 of the body with
 *    its keys sorted). A paid status stores the order and adds 30 days to the membership.
 * 3. The thank-you page (/[locale]/premium/?order=KEY) sends the buyer to the bot with t.me/<bot>?start=KEY; the bot
 *    checks the Telegram account is the username that paid and answers with a one-use invite link.
 * 4. /api/sweep, called by the robot every 2 hours, reminds members 3 days before expiry and removes expired ones.
 * Sources: docs/DATA_SOURCES.md, phase P3.
 */
import { offerAt, PREMIUM } from "./premium";

export type Locale = "es" | "en";

/** Workers KV, the part we use. */
export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  list(options: { prefix: string; cursor?: string }): Promise<{
    keys: { name: string }[];
    list_complete: boolean;
    cursor?: string;
  }>;
}

export interface PremiumEnv {
  PREMIUM: KV;
  NOWPAYMENTS_API_KEY: string;
  NOWPAYMENTS_IPN_SECRET: string;
  /** Optional, defaults to the production API. */
  NOWPAYMENTS_API_BASE?: string;
  TELEGRAM_BOT_TOKEN: string;
  /** Optional, defaults to https://api.telegram.org (a local mock in tests). */
  TELEGRAM_API_BASE?: string;
  TELEGRAM_CHAT_ID: string;
  /** The bot's username without @, for the t.me link. */
  TELEGRAM_BOT_USERNAME: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  PREMIUM_SWEEP_SECRET: string;
}

export const SITE_URL = "https://defiblaze.online";
const DAY = 86_400_000;

/** NOWPayments statuses where the buyer's funds are confirmed on chain ("confirmed", then "sending", then "finished"). */
export const PAID_STATUSES = new Set(["confirmed", "sending", "finished"]);

export interface Membership {
  /** Telegram username as typed (without @). */
  user: string;
  /** Monthly price this member pays; a launch member keeps US$3 while renewing on time. */
  priceUsd: number;
  /** Membership end, epoch ms. */
  paidUntil: number;
  locale: Locale;
  joinedAt: number;
  /** Set when the member opens the bot link. */
  telegramId?: number;
  /** paidUntil value the renewal reminder was sent for. */
  remindedFor?: number;
  /** paidUntil value the member was removed for. */
  removedFor?: number;
  /** This member already used one of the 100 launch slots. */
  launchSlot?: boolean;
}

export interface PaidOrder {
  user: string;
  priceUsd: number;
  paymentId: number | string;
  paidAt: number;
  locale: Locale;
}

export const subKey = (user: string) => `sub:${user.toLowerCase()}`;
export const orderKey = (key: string) => `order:${key}`;
export const LAUNCH_TAKEN_KEY = "meta:launchTaken";

/** Random 16-character key, base64url: valid in a t.me ?start= parameter (A-Z a-z 0-9 _ -, up to 64). */
export function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function buildOrderId(
  locale: Locale,
  key: string,
  user: string,
): string {
  return `dbp.${locale}.${key}.${user}`;
}

export function parseOrderId(
  id: unknown,
): { locale: Locale; key: string; user: string } | null {
  if (typeof id !== "string") return null;
  const m =
    /^dbp\.(es|en)\.([A-Za-z0-9_-]{8,64})\.([A-Za-z][A-Za-z0-9_]{4,31})$/.exec(
      id,
    );
  return m ? { locale: m[1] as Locale, key: m[2], user: m[3] } : null;
}

/**
 * Price for this user now: a launch member who renews before paidUntil + grace keeps the launch price; anyone else gets
 * the current offer (launch until the date or the slots run out, then regular).
 */
export function priceFor(
  now: number,
  launchTaken: number,
  sub: Membership | null,
): { priceUsd: number; launch: boolean } {
  if (
    sub &&
    sub.priceUsd <= PREMIUM.launchUsd &&
    now <= sub.paidUntil + PREMIUM.renewGraceDays * DAY
  ) {
    return { priceUsd: sub.priceUsd, launch: true };
  }
  const o = offerAt(now, launchTaken);
  return { priceUsd: o.priceUsd, launch: o.launch };
}

/** Membership after a payment: 30 more days from today or from the current end, whichever is later. */
export function applyPayment(
  sub: Membership | null,
  order: PaidOrder,
): { sub: Membership; newLaunchSlot: boolean } {
  const start = Math.max(order.paidAt, sub?.paidUntil ?? 0);
  const launchPrice = order.priceUsd <= PREMIUM.launchUsd;
  const newLaunchSlot = launchPrice && !sub?.launchSlot;
  return {
    sub: {
      ...sub,
      user: order.user,
      priceUsd: order.priceUsd,
      paidUntil: start + PREMIUM.membershipDays * DAY,
      locale: sub?.locale ?? order.locale,
      joinedAt: sub?.joinedAt ?? order.paidAt,
      launchSlot: sub?.launchSlot || launchPrice,
    },
    newLaunchSlot,
  };
}

/** What the sweep does with one membership now. */
export function sweepAction(
  sub: Membership,
  now: number,
): "remind" | "remove" | null {
  if (sub.telegramId === undefined) return null;
  if (now >= sub.paidUntil)
    return sub.removedFor === sub.paidUntil ? null : "remove";
  if (
    sub.paidUntil - now <= PREMIUM.remindDays * DAY &&
    sub.remindedFor !== sub.paidUntil
  )
    return "remind";
  return null;
}

/** NOWPayments signs JSON.stringify of the body with every object's keys sorted (their Node.js example). */
export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      out[k] = sortKeys((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

export async function hmacSha512Hex(
  secret: string,
  message: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, enc.encode(message)),
  );
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Same length and same characters, without stopping at the first difference. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyIpn(
  secret: string,
  body: unknown,
  signature: string | null,
): Promise<boolean> {
  if (!signature || !secret) return false;
  const expected = await hmacSha512Hex(secret, JSON.stringify(sortKeys(body)));
  return safeEqual(expected, signature.trim().toLowerCase());
}

// ---------------------------------------------------------------------------------------------------------------------
// Storage

export async function readJson<T>(kv: KV, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function launchTaken(kv: KV): Promise<number> {
  const n = Number(await kv.get(LAUNCH_TAKEN_KEY));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// NOWPayments

export async function createInvoice(
  env: PremiumEnv,
  input: { priceUsd: number; orderId: string; locale: Locale; key: string },
): Promise<string> {
  const base = env.NOWPAYMENTS_API_BASE || "https://api.nowpayments.io";
  const res = await fetch(`${base}/v1/invoice`, {
    method: "POST",
    headers: {
      "x-api-key": env.NOWPAYMENTS_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      price_amount: input.priceUsd,
      price_currency: "usd",
      order_id: input.orderId,
      order_description:
        input.locale === "es"
          ? "DefiBlaze Premium · 1 mes"
          : "DefiBlaze Premium · 1 month",
      ipn_callback_url: `${SITE_URL}/api/ipn`,
      success_url: `${SITE_URL}/${input.locale}/premium/?order=${input.key}`,
      cancel_url: `${SITE_URL}/${input.locale}/`,
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    invoice_url?: unknown;
    code?: unknown;
    message?: unknown;
  } | null;
  if (
    !res.ok ||
    typeof data?.invoice_url !== "string" ||
    !data.invoice_url.startsWith("https://")
  ) {
    // NOWPayments error code and message (never the key), e.g. "403 INVALID_API_KEY Invalid api key".
    const why = [res.status, data?.code, data?.message].filter((x) => typeof x === "string" || typeof x === "number");
    throw new Error(why.join(" ").slice(0, 200));
  }
  return data.invoice_url;
}

// ---------------------------------------------------------------------------------------------------------------------
// Telegram

export async function telegram<T = unknown>(
  env: Pick<PremiumEnv, "TELEGRAM_BOT_TOKEN" | "TELEGRAM_API_BASE">,
  method: string,
  body: Record<string, unknown>,
): Promise<T> {
  const base = env.TELEGRAM_API_BASE || "https://api.telegram.org";
  const res = await fetch(`${base}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    result?: T;
    description?: string;
  } | null;
  if (!data?.ok)
    throw new Error(
      `Telegram ${method}: ${data?.description ?? `HTTP ${res.status}`}`,
    );
  return data.result as T;
}

export function botLink(env: PremiumEnv, key: string): string {
  return `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${key}`;
}

export function fmtDate(ms: number, locale: Locale): string {
  return new Date(ms).toLocaleDateString(locale === "es" ? "es-AR" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

/** Bot texts, in the language the member paid in. */
export const BOT_TEXT = {
  es: {
    welcome:
      "Hola, soy el bot de DefiBlaze Premium. Para entrar al canal, pagá en defiblaze.online y tocá «Entrar al canal» después del pago.",
    notFound:
      "No encuentro ese pago todavía. Si acabás de pagar, esperá unos minutos a que se confirme y volvé a tocar el botón.",
    wrongUser: (user: string) =>
      `Este pago es para @${user}. Abrí el link desde esa cuenta de Telegram, o escribinos si te equivocaste de usuario.`,
    expired: (url: string) => `Tu membresía venció. Podés renovarla en ${url}`,
    invite: (until: string) =>
      `¡Pago confirmado! Tu acceso vale hasta el ${until}. Este link sirve una sola vez y vence en 24 horas:`,
    join: "Entrar al canal",
    status: (until: string) => `Tu membresía Premium vale hasta el ${until}.`,
    noMember: "No tenés una membresía activa con este usuario de Telegram.",
    remind: (until: string, url: string) =>
      `Tu membresía Premium vence el ${until}. Renovala en ${url} para no perder el acceso (y mantener tu precio).`,
    removed: (url: string) =>
      `Tu membresía Premium venció y saliste del canal. Cuando quieras volver, renová en ${url}`,
  },
  en: {
    welcome:
      "Hi, I'm the DefiBlaze Premium bot. To join the channel, pay at defiblaze.online and tap “Join the channel” after paying.",
    notFound:
      "I can't find that payment yet. If you just paid, wait a few minutes for it to confirm and tap the button again.",
    wrongUser: (user: string) =>
      `This payment is for @${user}. Open the link from that Telegram account, or write to us if you typed the wrong username.`,
    expired: (url: string) =>
      `Your membership has expired. You can renew it at ${url}`,
    invite: (until: string) =>
      `Payment confirmed! Your access is valid until ${until}. This link works once and expires in 24 hours:`,
    join: "Join the channel",
    status: (until: string) =>
      `Your Premium membership is valid until ${until}.`,
    noMember: "There is no active membership for this Telegram username.",
    remind: (until: string, url: string) =>
      `Your Premium membership ends on ${until}. Renew it at ${url} to keep your access (and your price).`,
    removed: (url: string) =>
      `Your Premium membership has ended and you left the channel. Renew at ${url} whenever you want to come back.`,
  },
} as const;

export function renewUrl(locale: Locale): string {
  return `${SITE_URL}/${locale}/?premium=1`;
}

export function json(
  data: unknown,
  status = 200,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}
