import { normalizeTelegramUser } from "../../src/lib/premium";
import {
  buildOrderId,
  createInvoice,
  json,
  launchTaken,
  type Locale,
  type Membership,
  priceFor,
  randomKey,
  readJson,
  subKey,
} from "../../src/lib/premium-server";
import { type Ctx, configured } from "../_types";

/**
 * POST /api/checkout {user, locale}: creates a NOWPayments invoice at the price this user gets and answers its URL.
 * Nothing is stored here; the order is saved when NOWPayments confirms the payment (/api/ipn).
 */
export async function onRequestPost({ request, env }: Ctx): Promise<Response> {
  if (!configured(env)) return json({ error: "not_configured" }, 503);
  const body = (await request.json().catch(() => null)) as {
    user?: unknown;
    locale?: unknown;
  } | null;
  const user =
    typeof body?.user === "string" ? normalizeTelegramUser(body.user) : null;
  if (!user) return json({ error: "invalid_user" }, 400);
  const locale: Locale = body?.locale === "en" ? "en" : "es";

  const now = Date.now();
  const [sub, taken] = await Promise.all([
    readJson<Membership>(env.PREMIUM, subKey(user)),
    launchTaken(env.PREMIUM),
  ]);
  const { priceUsd } = priceFor(now, taken, sub);
  const key = randomKey();
  try {
    const url = await createInvoice(env, {
      priceUsd,
      orderId: buildOrderId(locale, key, user),
      locale,
      key,
    });
    return json({ url, priceUsd });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error(`NOWPayments invoice: ${detail}`);
    // 424, not 502: Cloudflare replaces 502 answers with its own page and the reason is lost.
    return json({ error: "payment_provider", detail }, 424);
  }
}
