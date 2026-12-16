import {
  applyPayment,
  type Membership,
  LAUNCH_TAKEN_KEY,
  launchTaken,
  orderKey,
  PAID_STATUSES,
  type PaidOrder,
  parseOrderId,
  readJson,
  subKey,
  verifyIpn,
} from "../../src/lib/premium-server";
import { type Ctx, configured } from "../_types";

interface IpnBody {
  payment_id?: number | string;
  payment_status?: string;
  order_id?: string;
  price_amount?: number | string;
  price_currency?: string;
}

/**
 * POST /api/ipn: NOWPayments payment updates. The body must match the x-nowpayments-sig header; a paid status stores the
 * order once and adds 30 days to the membership. Answers 200 to anything signed, so NOWPayments does not retry it.
 */
export async function onRequestPost({ request, env }: Ctx): Promise<Response> {
  if (!configured(env)) return new Response("not configured", { status: 503 });
  const body = (await request.json().catch(() => null)) as IpnBody | null;
  if (
    !body ||
    !(await verifyIpn(
      env.NOWPAYMENTS_IPN_SECRET,
      body,
      request.headers.get("x-nowpayments-sig"),
    ))
  ) {
    return new Response("bad signature", { status: 401 });
  }
  const order = parseOrderId(body.order_id);
  const price = Number(body.price_amount);
  if (
    !order ||
    !PAID_STATUSES.has(String(body.payment_status)) ||
    String(body.price_currency).toLowerCase() !== "usd"
  ) {
    return new Response("ignored");
  }
  if (!Number.isFinite(price) || price <= 0) return new Response("ignored");
  if (await env.PREMIUM.get(orderKey(order.key)))
    return new Response("already applied");

  const paid: PaidOrder = {
    user: order.user,
    priceUsd: price,
    paymentId: body.payment_id ?? "",
    paidAt: Date.now(),
    locale: order.locale,
  };
  const current = await readJson<Membership>(env.PREMIUM, subKey(order.user));
  const { sub, newLaunchSlot } = applyPayment(current, paid);
  await env.PREMIUM.put(orderKey(order.key), JSON.stringify(paid));
  await env.PREMIUM.put(subKey(order.user), JSON.stringify(sub));
  if (newLaunchSlot)
    await env.PREMIUM.put(
      LAUNCH_TAKEN_KEY,
      String((await launchTaken(env.PREMIUM)) + 1),
    );
  return new Response("ok");
}
