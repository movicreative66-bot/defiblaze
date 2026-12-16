/**
 * Premium setup helper (phase P3). Never prints tokens or secrets.
 *   npm run premium:setup            — creates TELEGRAM_WEBHOOK_SECRET and PREMIUM_SWEEP_SECRET in .env.local if missing,
 *                                       then shows the bot's username, its rights in the channel and the webhook state.
 *   npm run premium:setup -- --webhook — points the bot at https://defiblaze.online/api/telegram (setWebhook with
 *                                       secret_token). Run it once the Cloudflare variables are set and deployed.
 * After --webhook, getUpdates (npm run telegram:chat-id) stops working: Telegram allows one or the other.
 */
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnv, optionalEnv } from "./lib/env";

const WEBHOOK_URL = "https://defiblaze.online/api/telegram";

function ensureSecret(name: string): void {
  if (optionalEnv(name)) return;
  const file = path.join(process.cwd(), ".env.local");
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  const value = randomBytes(32).toString("base64url");
  appendFileSync(
    file,
    `${current && !current.endsWith("\n") ? "\n" : ""}${name}=${value}\n`,
  );
  process.env[name] = value;
  console.log(`Created ${name} in .env.local`);
}

async function main(): Promise<void> {
  loadEnv();
  const token = optionalEnv("TELEGRAM_BOT_TOKEN");
  const chatId = optionalEnv("TELEGRAM_CHAT_ID");
  if (!token || !chatId)
    throw new Error(
      "TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be set in .env.local",
    );
  ensureSecret("TELEGRAM_WEBHOOK_SECRET");
  ensureSecret("PREMIUM_SWEEP_SECRET");
  const mask = (s: string) => s.split(token).join("***");

  const call = async <T>(
    method: string,
    body: Record<string, unknown> = {},
  ): Promise<T> => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json()) as {
      ok: boolean;
      result?: T;
      description?: string;
    };
    if (!data.ok)
      throw new Error(
        mask(`Telegram ${method}: ${data.description ?? `HTTP ${res.status}`}`),
      );
    return data.result as T;
  };

  const me = await call<{ id: number; username: string }>("getMe");
  console.log(`Bot username (TELEGRAM_BOT_USERNAME): ${me.username}`);
  const member = await call<Record<string, unknown>>("getChatMember", {
    chat_id: chatId,
    user_id: me.id,
  });
  const rights = [
    "status",
    "can_post_messages",
    "can_invite_users",
    "can_restrict_members",
  ]
    .map((k) => `${k}=${String(member[k])}`)
    .join(" ");
  console.log(`Bot in the channel: ${rights}`);

  if (process.argv.includes("--webhook")) {
    await call("setWebhook", {
      url: WEBHOOK_URL,
      secret_token: optionalEnv("TELEGRAM_WEBHOOK_SECRET"),
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });
    console.log(`Webhook set to ${WEBHOOK_URL}`);
  }
  const info = await call<{
    url: string;
    pending_update_count: number;
    last_error_message?: string;
  }>("getWebhookInfo");
  console.log(
    `Webhook: ${info.url || "(none)"} · pending ${info.pending_update_count}` +
      (info.last_error_message
        ? ` · last error: ${mask(info.last_error_message)}`
        : ""),
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
