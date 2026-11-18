#!/usr/bin/env node
// GĐ6 - RECOVER (RC.CO-3): gửi thông báo tiến trình khôi phục tới nhóm qua bot Telegram của GĐ4.
//   node docker/recover/notify.mjs "<nội dung>"
// Token/chat id đọc từ docker/detect/.env.detect (bị .gitignore). Không cấu hình thì không gửi gì (thoát 0).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendTelegram } from '../detect/telegram.mjs';

const envFile = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'detect', '.env.detect');
if (existsSync(envFile)) {
  for (const l of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const text = process.argv.slice(2).join(' ').trim();
if (!text) process.exit(0);
const r = await sendTelegram(`${text}\nHệ thống: ITDesk (lab)`);
console.log(r.skipped ? 'Telegram chưa cấu hình: bỏ qua.' : r.ok ? 'Đã gửi Telegram.' : `Gửi Telegram lỗi: ${r.status ?? r.error}`);
