/**
 * Helper for setting up the Premium channel: prints the chats the bot has seen (from the Bot API's getUpdates), so the
 * private channel's id (like -100…) can be copied into TELEGRAM_CHAT_ID. Add the bot to the channel as an admin and
 * post any message there first. Reads TELEGRAM_BOT_TOKEN from .env.local; never prints the token.
 * Usage: npm run telegram:chat-id
 */
import { loadEnv, optionalEnv } from "./lib/env";

interface Update {
  message?: { chat: { id: number; title?: string; type: string } };
  channel_post?: { chat: { id: number; title?: string; type: string } };
  my_chat_member?: { chat: { id: number; title?: string; type: string } };
}

async function main(): Promise<void> {
  loadEnv();
  const token = optionalEnv("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set in .env.local");
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, { signal: AbortSignal.timeout(30_000) });
  const body = (await res.json()) as { ok: boolean; result?: Update[]; description?: string };
  if (!body.ok) throw new Error(`Telegram getUpdates: ${(body.description ?? `HTTP ${res.status}`).split(token).join("***")}`);
  const chats = new Map<number, string>();
  for (const u of body.result ?? []) {
    const c = u.channel_post?.chat ?? u.my_chat_member?.chat ?? u.message?.chat;
    if (c) chats.set(c.id, `${c.type}${c.title ? ` "${c.title}"` : ""}`);
  }
  if (!chats.size) console.log("No chats yet: add the bot to the channel as an admin, post a message there, and run this again.");
  for (const [id, what] of chats) console.log(`${id}  ${what}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
