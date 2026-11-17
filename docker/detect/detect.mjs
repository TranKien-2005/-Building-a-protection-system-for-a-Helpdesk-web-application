#!/usr/bin/env node
// GĐ4 - DETECT: theo dõi log ứng dụng + audit log WAF, áp dụng quy tắc R1-R7, gửi cảnh báo Telegram.
// Chỉ đọc log của container lab (docker exec ... tail); không ghi vào DB hay vào ứng dụng.
//
//   node docker/detect/detect.mjs                      theo dõi liên tục (chỉ sự kiện MỚI từ lúc khởi động)
//   node docker/detect/detect.mjs --dry-run            như trên nhưng không gửi Telegram dù đã cấu hình
//   node docker/detect/detect.mjs --test-telegram      gửi 1 tin kiểm tra kết nối rồi thoát
//   node docker/detect/detect.mjs --replay-app f.log --replay-waf a.json   phân tích lại tệp log có sẵn (không cần Docker)
//   Tùy chọn: --out <tệp.jsonl> (ghi cảnh báo), --interval <giây> (mặc định 1)
import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Detector, loadConfig, parseAppLine, parseWafLine, formatAlert, formatConsole } from './rules.mjs';
import { sendTelegram, telegramConfig } from './telegram.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// ---- đọc tệp cấu hình cục bộ (không có thư viện dotenv); biến đã có trong môi trường được ưu tiên
const envFile = resolve(here, '.env.detect');
if (existsSync(envFile)) {
  for (const l of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };

const API = process.env.DETECT_API_CONTAINER || 'itdesk-api-1';
const WAF = process.env.DETECT_WAF_CONTAINER || 'itdesk-waf-1';
const APP_LOG = '/var/log/itdesk/app.log';
const WAF_LOG = '/var/log/modsecurity/audit/audit.json';
const outFile = opt('out');
if (outFile) mkdirSync(dirname(resolve(outFile)), { recursive: true });

const tg = flag('dry-run') ? { enabled: false } : telegramConfig();
const detector = new Detector(loadConfig());
const stats = { events: 0, alerts: 0, sent: 0, failed: 0 };

async function emit(a, observedAt = Date.now()) {
  a.detectedAt = observedAt;
  a.latencyMs = observedAt - a.time;
  stats.alerts++;
  console.log(`${new Date(observedAt).toISOString()} ${formatConsole(a)} (trễ ${a.latencyMs} ms)`);
  if (outFile) appendFileSync(resolve(outFile), JSON.stringify({ ...a, message: formatAlert(a) }) + '\n');
  if (tg.enabled) {
    const r = await sendTelegram(formatAlert(a), tg);
    if (r.ok) stats.sent++;
    else { stats.failed++; console.error(`  ! gửi Telegram thất bại: ${r.error ?? r.status}`); }
  }
}

const replayMode = Boolean(opt('replay-app') || opt('replay-waf'));

async function handleLines(lines, parse) {
  for (const line of lines) {
    const ev = parse(line);
    if (!ev) continue;
    stats.events++;
    for (const a of detector.ingest(ev)) await emit(a, replayMode ? ev.time : Date.now());
  }
}

// ---- chế độ phân tích lại tệp
if (replayMode) {
  for (const [f, parse] of [[opt('replay-app'), parseAppLine], [opt('replay-waf'), parseWafLine]]) {
    if (!f) continue;
    await handleLines(readFileSync(f, 'utf8').split(/\r?\n/).filter(Boolean), parse);
  }
  console.log(`Phân tích lại xong: ${stats.events} sự kiện, ${stats.alerts} cảnh báo.`);
  process.exit(0);
}

// ---- kiểm tra kết nối Telegram
if (flag('test-telegram')) {
  const cfg = telegramConfig();
  if (!cfg.enabled) { console.error('Chưa cấu hình TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID (xem docs/detect/README.md).'); process.exit(2); }
  const r = await sendTelegram('ITDesk Detect: tin kiểm tra kết nối (lab).', cfg);
  console.log(r.ok ? 'Đã gửi tin kiểm tra. Hãy xem điện thoại.' : `Gửi thất bại: ${r.error ?? r.status}`);
  process.exit(r.ok ? 0 : 1);
}

// ---- theo dõi liên tục
function dockerExec(container, cmd) {
  return new Promise((res) => {
    execFile('docker', ['exec', container, 'sh', '-c', cmd], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
      res(err ? null : stdout);
    });
  });
}

const sources = [
  { name: 'app', container: API, file: APP_LOG, parse: parseAppLine, offset: null },
  { name: 'waf', container: WAF, file: WAF_LOG, parse: parseWafLine, offset: null },
];

async function size(s) {
  const out = await dockerExec(s.container, `wc -c < ${s.file}`);
  return out ? Number.parseInt(out.toString().trim(), 10) : null;
}

async function poll(s) {
  if (s.offset === null) { s.offset = await size(s); return; } // bắt đầu từ cuối tệp: chỉ xử lý sự kiện mới
  const out = await dockerExec(s.container, `tail -c +${s.offset + 1} ${s.file}`);
  if (!out || out.length === 0) return;
  const last = out.lastIndexOf(0x0a);
  if (last < 0) return; // chưa có dòng hoàn chỉnh
  const chunk = out.subarray(0, last + 1);
  s.offset += chunk.length;
  await handleLines(chunk.toString('utf8').split('\n').filter(Boolean), s.parse);
}

const cfg = detector.cfg;
console.log(`ITDesk Detect bắt đầu. Telegram: ${tg.enabled ? 'BẬT' : 'TẮT (chỉ in console)'} | R1 ${cfg.r1.count}/${cfg.r1.windowSec}s, R2 ${cfg.r2.count}/${cfg.r2.windowSec}s, R4 ${cfg.r4.count}/${cfg.r4.windowSec}s, R6 ${cfg.r6.badCurrentCount}/${cfg.r6.badCurrentWindowSec}s`);
for (const s of sources) {
  s.offset = await size(s);
  console.log(`  nguồn ${s.name}: ${s.container}:${s.file} ${s.offset === null ? '(không đọc được)' : `từ byte ${s.offset}`}`);
}
if (sources.some((s) => s.offset === null)) console.error('Cảnh báo: có nguồn log không đọc được (container chưa chạy?).');

const intervalMs = Math.max(0.5, Number(opt('interval') ?? 1)) * 1000;
let stop = false;
process.on('SIGINT', () => { stop = true; });
process.on('SIGTERM', () => { stop = true; });
while (!stop) {
  for (const s of sources) await poll(s);
  await new Promise((r) => setTimeout(r, intervalMs));
}
console.log(`\nDừng. Sự kiện đã xử lý: ${stats.events}, cảnh báo: ${stats.alerts}, gửi Telegram: ${stats.sent}, lỗi gửi: ${stats.failed}.`);
