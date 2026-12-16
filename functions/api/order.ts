import {
  botLink,
  json,
  type Membership,
  orderKey,
  type PaidOrder,
  readJson,
  subKey,
} from "../../src/lib/premium-server";
import { type Ctx, configured } from "../_types";

/** GET /api/order?id=KEY: has this payment been confirmed? If so, the bot link that lets the buyer in. */
export async function onRequestGet({ request, env }: Ctx): Promise<Response> {
  if (!configured(env)) return json({ error: "not_configured" }, 503);
  const key = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key))
    return json({ error: "invalid" }, 400);
  const order = await readJson<PaidOrder>(env.PREMIUM, orderKey(key));
  if (!order) return json({ status: "pending" });
  const sub = await readJson<Membership>(env.PREMIUM, subKey(order.user));
  return json({
    status: "paid",
    user: order.user,
    paidUntil: sub?.paidUntil ?? null,
    bot: botLink(env, key),
  });
}
