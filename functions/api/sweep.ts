import {
  BOT_TEXT,
  fmtDate,
  json,
  type Membership,
  readJson,
  renewUrl,
  safeEqual,
  sweepAction,
  telegram,
} from "../../src/lib/premium-server";
import { type Ctx, configured } from "../_types";

/**
 * POST /api/sweep (Authorization: Bearer PREMIUM_SWEEP_SECRET), called by the robot every 2 hours: reminds members 3 days before
 * their membership ends and removes the ones that ended (unbanChatMember removes a member and lets them rejoin later).
 */
export async function onRequestPost({ request, env }: Ctx): Promise<Response> {
  if (!configured(env)) return json({ error: "not_configured" }, 503);
  const auth = request.headers.get("Authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${env.PREMIUM_SWEEP_SECRET}`))
    return json({ error: "forbidden" }, 403);

  const now = Date.now();
  let members = 0;
  let reminded = 0;
  let removed = 0;
  let failed = 0;
  let cursor: string | undefined;
  do {
    const page = await env.PREMIUM.list({ prefix: "sub:", cursor });
    for (const { name } of page.keys) {
      const sub = await readJson<Membership>(env.PREMIUM, name);
      if (!sub) continue;
      if (sub.paidUntil > now) members++;
      const action = sweepAction(sub, now);
      if (!action || sub.telegramId === undefined) continue;
      const tx = BOT_TEXT[sub.locale];
      try {
        if (action === "remind") {
          await telegram(env, "sendMessage", {
            chat_id: sub.telegramId,
            text: tx.remind(
              fmtDate(sub.paidUntil, sub.locale),
              renewUrl(sub.locale),
            ),
          });
          await env.PREMIUM.put(
            name,
            JSON.stringify({ ...sub, remindedFor: sub.paidUntil }),
          );
          reminded++;
        } else {
          await telegram(env, "unbanChatMember", {
            chat_id: env.TELEGRAM_CHAT_ID,
            user_id: sub.telegramId,
          });
          await env.PREMIUM.put(
            name,
            JSON.stringify({ ...sub, removedFor: sub.paidUntil }),
          );
          removed++;
          // The member may have blocked the bot; the removal already happened.
          await telegram(env, "sendMessage", {
            chat_id: sub.telegramId,
            text: tx.removed(renewUrl(sub.locale)),
          }).catch(() => undefined);
        }
      } catch (err) {
        failed++;
        console.error(err instanceof Error ? err.message : err);
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return json({ members, reminded, removed, failed });
}
