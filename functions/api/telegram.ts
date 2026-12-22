import {
  BOT_TEXT,
  fmtDate,
  type Locale,
  type Membership,
  orderKey,
  type PaidOrder,
  type PremiumEnv,
  readJson,
  renewUrl,
  safeEqual,
  subKey,
  telegram,
} from "../../src/lib/premium-server";
import { type Ctx, configured } from "../_types";

interface Update {
  message?: {
    chat: { id: number; type: string };
    from?: { id: number; username?: string; language_code?: string };
    text?: string;
  };
}

/**
 * POST /api/telegram: the bot's webhook (setWebhook with secret_token; Telegram sends it in
 * X-Telegram-Bot-Api-Secret-Token). Handles "/start KEY" from the thank-you page, "/start" and "/estado" (/status).
 */
/** Bot paused on 2026-12-22 at the owner's request: set to false to answer messages again. */
const PAUSED = true;

export async function onRequestPost({ request, env }: Ctx): Promise<Response> {
  // 200 so Telegram drops the update instead of retrying it.
  if (PAUSED) return new Response("paused", { status: 200 });
  if (!configured(env)) return new Response("not configured", { status: 503 });
  const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
  if (!safeEqual(secret, env.TELEGRAM_WEBHOOK_SECRET))
    return new Response("forbidden", { status: 403 });
  const update = (await request.json().catch(() => null)) as Update | null;
  const msg = update?.message;
  if (
    msg?.chat.type === "private" &&
    msg.from &&
    typeof msg.text === "string"
  ) {
    try {
      await handle(env, msg.chat.id, msg.from, msg.text.trim());
    } catch (err) {
      console.error(err instanceof Error ? err.message : err);
    }
  }
  return new Response("ok");
}

async function handle(
  env: PremiumEnv,
  chatId: number,
  from: { id: number; username?: string; language_code?: string },
  text: string,
): Promise<void> {
  const fallback: Locale = from.language_code?.startsWith("es") ? "es" : "en";
  const say = (t: string, extra: Record<string, unknown> = {}) =>
    telegram(env, "sendMessage", { chat_id: chatId, text: t, ...extra });

  const [command, arg] = text.split(/\s+/, 2);
  if (/^\/(estado|status)(@\w+)?$/i.test(command)) {
    const sub = from.username
      ? await readJson<Membership>(env.PREMIUM, subKey(from.username))
      : null;
    const tx = BOT_TEXT[sub?.locale ?? fallback];
    await say(
      sub && sub.paidUntil > Date.now()
        ? tx.status(fmtDate(sub.paidUntil, sub.locale))
        : tx.noMember,
    );
    return;
  }
  if (!/^\/start(@\w+)?$/i.test(command)) {
    await say(BOT_TEXT[fallback].welcome);
    return;
  }
  if (!arg || !/^[A-Za-z0-9_-]{8,64}$/.test(arg)) {
    await say(BOT_TEXT[fallback].welcome);
    return;
  }

  const order = await readJson<PaidOrder>(env.PREMIUM, orderKey(arg));
  if (!order) {
    await say(BOT_TEXT[fallback].notFound);
    return;
  }
  const tx = BOT_TEXT[order.locale];
  if ((from.username ?? "").toLowerCase() !== order.user.toLowerCase()) {
    await say(tx.wrongUser(order.user));
    return;
  }
  const sub = await readJson<Membership>(env.PREMIUM, subKey(order.user));
  if (!sub || sub.paidUntil <= Date.now()) {
    await say(tx.expired(renewUrl(order.locale)));
    return;
  }
  if (sub.telegramId !== from.id) {
    await env.PREMIUM.put(
      subKey(order.user),
      JSON.stringify({ ...sub, telegramId: from.id }),
    );
  }
  // Lets back in someone removed after an earlier expiry; does nothing to others.
  await telegram(env, "unbanChatMember", {
    chat_id: env.TELEGRAM_CHAT_ID,
    user_id: from.id,
    only_if_banned: true,
  });
  const link = await telegram<{ invite_link: string }>(
    env,
    "createChatInviteLink",
    {
      chat_id: env.TELEGRAM_CHAT_ID,
      name: `@${order.user}`.slice(0, 32),
      member_limit: 1,
      expire_date: Math.floor(Date.now() / 1000) + 86_400,
    },
  );
  await say(tx.invite(fmtDate(sub.paidUntil, order.locale)), {
    reply_markup: {
      inline_keyboard: [[{ text: tx.join, url: link.invite_link }]],
    },
  });
}
