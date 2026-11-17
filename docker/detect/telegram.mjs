// GĐ4 - Gửi cảnh báo qua bot Telegram (DE.AE-5). Mã thông báo và chat id đọc từ biến môi trường, KHÔNG ghi trong mã nguồn:
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID  (đặt trong docker/detect/.env.detect, tệp bị .gitignore)
//   TELEGRAM_API_BASE  (tùy chọn, mặc định https://api.telegram.org; dùng để thử với máy chủ giả trong lab)
// Thiếu cấu hình: chỉ in ra console (chế độ "khô"), không gửi gì ra ngoài.

export function telegramConfig(env = process.env) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  const base = (env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '');
  return { enabled: Boolean(token && chatId), token, chatId, base };
}

/** Gửi một tin nhắn. Không bao giờ ném lỗi ra ngoài (không làm sập bộ giám sát); trả { ok, status|error }. */
export async function sendTelegram(text, cfg = telegramConfig()) {
  if (!cfg.enabled) return { ok: false, skipped: true };
  try {
    const res = await fetch(`${cfg.base}/bot${cfg.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: cfg.chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    // thông báo lỗi không chứa token (URL không được in ra)
    return { ok: false, error: String(e?.cause?.code ?? e?.name ?? 'lỗi mạng') };
  }
}
