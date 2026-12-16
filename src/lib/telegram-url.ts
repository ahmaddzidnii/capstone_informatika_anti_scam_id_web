export const DEFAULT_TELEGRAM_BOT_URL = "https://t.me/antiscamid_dev_bot";

/** Resolve the runtime Telegram bot link while ignoring build-time dummy placeholders. */
export function getTelegramBotUrl(): string {
  // Bracket notation prevents Next.js from statically inlining a build-time NEXT_PUBLIC_* value.
  const candidates = [
    process.env.TELEGRAM_BOT_URL,
    process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"],
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;

    try {
      const parsed = new URL(trimmed);
      const isHttp =
        parsed.protocol === "https:" || parsed.protocol === "http:";
      if (isHttp && !parsed.pathname.toLowerCase().includes("dummy_bot")) {
        return trimmed;
      }
    } catch {
      // Ignore malformed env values and fall through to next candidate/default.
    }
  }

  return DEFAULT_TELEGRAM_BOT_URL;
}
