#!/usr/bin/env node
// GĐ5 - RESPOND: bộ công cụ ứng phó sự cố cho lab ITDesk (NIST CSF 1.1: RS.RP-1, RS.AN-1, RS.MI-1, RS.MI-2, RS.CO-2).
// Chạy trên máy host (Node 18+, Docker CLI). Không có phụ thuộc npm. CHỈ dùng với hệ thống lab của dự án.
//
//   node docker/respond/respond.mjs status                     # jail Fail2ban, IP đang bị chặn, danh sách deny trong WAF
//   node docker/respond/respond.mjs unban <ip|--all>           # gỡ chặn (bước "khôi phục" của quy trình)
//   node docker/respond/respond.mjs disable-user <email>       # vô hiệu hóa tài khoản nghi vấn (cắt mọi phiên ngay lập tức)
//   node docker/respond/respond.mjs enable-user <email>        # kích hoạt lại + mở khóa sau khi xử lý xong
//   node docker/respond/respond.mjs attack <login|waf>         # tạo sự cố MẪU từ container "máy kiểm thử" trong mạng Docker
//   node docker/respond/respond.mjs reset                      # đưa lab về trạng thái sạch để diễn tập lại
//   node docker/respond/respond.mjs evidence <INC-ID> [--ip <ip>] [--minutes 60]
//                                                              # thu bằng chứng + dòng thời gian + bản nháp biên bản sự cố
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const C = {
  f2b: process.env.RESPOND_F2B_CONTAINER || 'itdesk-fail2ban-1',
  waf: process.env.RESPOND_WAF_CONTAINER || 'itdesk-waf-1',
  api: process.env.RESPOND_API_CONTAINER || 'itdesk-api-1',
  db: process.env.RESPOND_DB_CONTAINER || 'itdesk-db-1',
  network: process.env.RESPOND_NETWORK || 'itdesk_default',
  attackerImage: process.env.RESPOND_ATTACKER_IMAGE || 'itdesk-api:lab',
};
const JAILS = ['itdesk-waf', 'itdesk-login'];
const BASE = (process.env.RESPOND_BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.RESPOND_ADMIN_EMAIL || 'admin@itdesk.local';
const ADMIN_PASSWORD = process.env.RESPOND_ADMIN_PASSWORD || process.env.SEED_PASSWORD || 'Lab#Itdesk2026';

const vnTime = (d) =>
  new Date(d).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false }).replace(',', '');
const IP_RE = /^(?:\d{1,3}\.){3}\d{1,3}$|^[0-9a-f:]+$/i;

function docker(args, { input, allowFail = false } = {}) {
  const r = spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0 && !allowFail) {
    throw new Error(`docker ${args.slice(0, 3).join(' ')} ... thất bại: ${(r.stderr || '').trim().split('\n').pop()}`);
  }
  return r.stdout ?? '';
}
const f2b = (...a) => docker(['exec', C.f2b, 'fail2ban-client', ...a]);

function bannedIps(jail) {
  const out = f2b('status', jail);
  const line = out.split('\n').find((l) => l.includes('Banned IP list')) ?? '';
  return line.split(':').slice(1).join(':').trim().split(/\s+/).filter(Boolean);
}

// ------------------------------------------------------------------ status / unban
function cmdStatus() {
  console.log(`Trạng thái ứng phó lúc ${vnTime(Date.now())} (giờ VN)\n`);
  for (const j of JAILS) {
    const out = f2b('status', j);
    const get = (k) => (out.split('\n').find((l) => l.includes(k)) ?? '').split(':').slice(1).join(':').trim();
    console.log(`[${j}]  đang khớp: ${get('Currently failed')} | tổng khớp: ${get('Total failed')} | ` +
      `đang chặn: ${get('Currently banned')} | tổng đã chặn: ${get('Total banned')}`);
    console.log(`   IP bị chặn: ${get('Banned IP list') || '(không có)'}`);
  }
  const deny = docker(['exec', C.waf, 'sh', '-c', 'cat /etc/nginx/blocklist/*.conf 2>/dev/null'], { allowFail: true }).trim();
  console.log(`\nDanh sách deny trong WAF (/etc/nginx/blocklist):\n${deny || '(trống)'}`);
}

function cmdUnban(target) {
  if (!target) throw new Error('Thiếu IP. Dùng: unban <ip> hoặc unban --all');
  if (target === '--all') {
    console.log(f2b('unban', '--all').trim() + ' IP đã được gỡ chặn.');
    return;
  }
  if (!IP_RE.test(target)) throw new Error(`IP không hợp lệ: ${target}`);
  let n = 0;
  for (const j of JAILS) if (bannedIps(j).includes(target)) { f2b('set', j, 'unbanip', target); n++; console.log(`Gỡ chặn ${target} khỏi ${j}`); }
  if (!n) console.log(`${target} không bị chặn ở jail nào.`);
  console.log('WAF tự nạp lại danh sách trong khoảng 1-2 giây.');
}

// ------------------------------------------------------------------ tài khoản (qua API quản trị)
async function api(method, path, { token, json } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { method, headers, body: json ? JSON.stringify(json) : undefined });
  let data = null;
  try { data = await res.json(); } catch { /* trang lỗi HTML */ }
  return { status: res.status, data };
}
async function adminFindUser(email) {
  const host = new URL(BASE).hostname;
  if (!['localhost', '127.0.0.1'].includes(host)) throw new Error('Chỉ dùng với lab cục bộ.');
  const login = await api('POST', '/api/auth/login', { json: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const token = login.data?.data?.token;
  if (!token) throw new Error(`Đăng nhập admin thất bại (HTTP ${login.status}). Nếu IP máy host đang bị chặn: unban trước.`);
  const r = await api('GET', `/api/admin/users?pageSize=100&q=${encodeURIComponent(email)}`, { token });
  const list = r.data?.data?.items ?? r.data?.data ?? [];
  const u = list.find((x) => x.email === email);
  if (!u) throw new Error(`Không tìm thấy người dùng ${email}`);
  return { token, u };
}
async function cmdDisableUser(email) {
  const { token, u } = await adminFindUser(email);
  const r = await api('PATCH', `/api/admin/users/${u.id}`, { token, json: { isActive: false } });
  console.log(`Vô hiệu hóa ${email} (id ${u.id}): HTTP ${r.status}. Mọi phiên (JWT) của tài khoản này bị từ chối ngay ở yêu cầu kế tiếp.`);
}
async function cmdEnableUser(email) {
  const { token, u } = await adminFindUser(email);
  const a = await api('PATCH', `/api/admin/users/${u.id}`, { token, json: { isActive: true } });
  const b = await api('POST', `/api/admin/users/${u.id}/unlock`, { token });
  console.log(`Kích hoạt lại ${email}: HTTP ${a.status}; mở khóa: HTTP ${b.status}. Nên yêu cầu người dùng đổi mật khẩu.`);
}

// ------------------------------------------------------------------ sự cố mẫu
function cmdAttack(kind) {
  if (!['login', 'waf'].includes(kind)) throw new Error('Dùng: attack login | attack waf');
  console.log(`Chạy container "máy kiểm thử" trong mạng ${C.network} (đích cố định http://waf:8080)...\n`);
  const r = spawnSync('docker', ['run', '--rm', '--name', 'itdesk-lab-attacker', '--network', C.network,
    '-v', `${here}:/lab:ro`, '--entrypoint', 'node', C.attackerImage, '/lab/lab-attack.mjs', kind], { stdio: 'inherit' });
  process.exitCode = r.status ?? 1;
}

// ------------------------------------------------------------------ bằng chứng + biên bản
function parseArgs(rest) {
  const o = { minutes: 60 };
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--ip') o.ip = rest[++i];
    else if (rest[i] === '--minutes') o.minutes = Number(rest[++i]);
  }
  return o;
}
function readContainerFile(container, path) {
  return docker(['exec', container, 'cat', path], { allowFail: true });
}
const parseJson = (l) => { try { return JSON.parse(l); } catch { return null; } };

function cmdEvidence(id, rest) {
  if (!id || !/^INC-[A-Za-z0-9-]+$/.test(id)) throw new Error('Mã sự cố dạng INC-20261117-01');
  const o = parseArgs(rest);
  const since = Date.now() - o.minutes * 60_000;
  const dir = join(root, 'docs', 'respond', 'incidents', id);
  mkdirSync(join(dir, 'evidence'), { recursive: true });

  // 1) Fail2ban: dòng ban/unban/found
  const f2bLines = readContainerFile(C.f2b, '/data/db/fail2ban.log').split('\n').filter((l) => {
    const t = Date.parse(l.slice(0, 19).replace(' ', 'T') + 'Z');
    return t >= since && / (Ban|Unban|Found|Restore Ban) /.test(l) && (!o.ip || l.includes(o.ip));
  });
  const bans = f2bLines.filter((l) => / Ban /.test(l));
  if (!o.ip) {
    const m = bans.at(-1)?.match(/ Ban (\S+)/);
    if (m) o.ip = m[1];
  }
  if (!o.ip) throw new Error('Không tìm thấy IP bị chặn trong khoảng thời gian; truyền --ip <ip>.');
  const f2bForIp = f2bLines.filter((l) => l.includes(o.ip));
  writeFileSync(join(dir, 'evidence', 'fail2ban.log'), f2bForIp.join('\n') + '\n');

  // 2) Audit log WAF (rút gọn: KHÔNG lưu header, thân yêu cầu hay token)
  const waf = readContainerFile(C.waf, '/var/log/modsecurity/audit/audit.json').split('\n').map(parseJson).filter(Boolean)
    .map((j) => j.transaction)
    .filter((t) => t.client_ip === o.ip && Date.parse(t.time_stamp + ' UTC') >= since)
    .map((t) => ({
      time: new Date(t.time_stamp + ' UTC').toISOString(),
      ip: t.client_ip,
      method: t.request?.method,
      uri: String(t.request?.uri ?? '').slice(0, 160),
      status: t.response?.http_code,
      blocked_by_waf: t.is_interrupted,
      rules: [...new Set((t.messages ?? []).map((m) => m.details?.ruleId).filter((r) => r && !/^(949|959|980)/.test(r)))],
    }));
  writeFileSync(join(dir, 'evidence', 'waf-audit.jsonl'), waf.map((x) => JSON.stringify(x)).join('\n') + '\n');

  // 3) Log ứng dụng (trường đã chọn)
  const allApp = readContainerFile(C.api, '/var/log/itdesk/app.log').split('\n').map(parseJson)
    .filter((j) => j && j.event && Date.parse(j.time) >= since);
  const pick = (j) => ({ time: j.time, event: j.event, ip: j.ip, user_id: j.user_id ?? null, entity_id: j.entity_id ?? null,
    reason: j.reason, attempts: j.attempts, path: j.path });
  const app = allApp.filter((j) => j.ip === o.ip).map(pick);
  // Thao tác xử lý của quản trị viên (từ IP khác) trên các tài khoản bị nhắm: mở khóa, vô hiệu hóa, kích hoạt lại, đổi mật khẩu
  const targets = new Set(app.filter((e) => ['login_failed', 'account_locked'].includes(e.event) && e.user_id).map((e) => String(e.user_id)));
  const ADMIN_EVENTS = ['user_unlocked', 'user_deactivated', 'user_activated', 'password_reset', 'token_revoked'];
  // chỉ tính thao tác SAU sự kiện đầu tiên của IP nguồn (bỏ thao tác dọn dẹp trước sự cố)
  const firstSeen = Math.min(...[...app.map((e) => Date.parse(e.time)), ...waf.map((x) => Date.parse(x.time))].filter(Number.isFinite));
  const adminActs = allApp.filter((j) => ADMIN_EVENTS.includes(j.event) && targets.has(String(j.entity_id ?? j.user_id)) &&
    Date.parse(j.time) >= firstSeen).map(pick);
  writeFileSync(join(dir, 'evidence', 'app-events.jsonl'), [...app, ...adminActs].map((x) => JSON.stringify(x)).join('\n') + '\n');
  // Ánh xạ user_id -> email (dữ liệu giả) để biên bản dễ đọc
  const ids = [...new Set([...targets, ...adminActs.map((e) => String(e.user_id))])].filter((x) => /^\d+$/.test(x));
  const emails = {};
  if (ids.length) {
    const out = docker(['exec', C.db, 'psql', '-U', process.env.POSTGRES_USER || 'itdesk', '-d', process.env.POSTGRES_DB || 'itdesk',
      '-At', '-F', '|', '-c', `SELECT id, email FROM users WHERE id IN (${ids.join(',')})`], { allowFail: true });
    for (const l of out.split('\n')) { const [i, e] = l.trim().split('|'); if (e) emails[i] = e; }
  }
  const who = (id) => (emails[String(id)] ? `${emails[String(id)]} (id ${id})` : `user_id ${id}`);

  // 4) Bảng audit_logs (CSDL) cho IP này
  const sql = `COPY (SELECT a.created_at, a.action, u.email AS actor, a.entity_type, a.entity_id, a.ip, a.metadata
    FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
    WHERE a.ip = '${o.ip}' AND a.created_at >= to_timestamp(${Math.floor(since / 1000)}) ORDER BY a.id) TO STDOUT WITH CSV HEADER`;
  const csv = docker(['exec', C.db, 'psql', '-U', process.env.POSTGRES_USER || 'itdesk', '-d', process.env.POSTGRES_DB || 'itdesk', '-c', sql], { allowFail: true });
  writeFileSync(join(dir, 'evidence', 'audit_logs.csv'), csv);

  // 5) Nginx WAF từ chối do danh sách deny
  const lr = spawnSync('docker', ['logs', '--since', `${o.minutes}m`, C.waf], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const ngx = `${lr.stdout ?? ''}\n${lr.stderr ?? ''}`;
  const denied = ngx.split('\n').filter((l) => l.includes('access forbidden by rule') && l.includes(o.ip));
  const reloads = ngx.split('\n').filter((l) => l.includes('fail2ban-reload'));
  writeFileSync(join(dir, 'evidence', 'waf-denied.log'), [...reloads, ...denied].join('\n') + '\n');

  // 6) Dòng thời gian
  const tl = [];
  const first = (arr) => arr[0];
  const appFails = app.filter((e) => e.event === 'login_failed');
  if (first(waf)) tl.push([first(waf).time, 'Phát hiện', `Yêu cầu đầu tiên từ ${o.ip} được WAF ghi nhận (${first(waf).method} ${first(waf).uri.slice(0, 60)})`]);
  if (first(appFails)) tl.push([first(appFails).time, 'Phát hiện', `Đăng nhập sai đầu tiên vào ${who(first(appFails).user_id)}, lý do ${first(appFails).reason}`]);
  for (const e of app.filter((x) => x.event === 'login_success')) tl.push([e.time, 'Phân tích', `CHÚ Ý: đăng nhập THÀNH CÔNG từ IP nguồn vào ${who(e.user_id)}`]);
  for (const e of app.filter((x) => x.event === 'account_locked')) tl.push([e.time, 'Ngăn chặn (ứng dụng)', `Ứng dụng khóa tài khoản ${who(e.user_id)}`]);
  const wafBlocked = waf.filter((x) => x.blocked_by_waf);
  if (wafBlocked.length) tl.push([wafBlocked[0].time, 'Ngăn chặn (WAF)', `WAF chặn ${wafBlocked.length} yêu cầu, luật: ${[...new Set(wafBlocked.flatMap((x) => x.rules))].join(', ')}`]);
  for (const l of f2bForIp) {
    const t = new Date(l.slice(0, 23).replace(' ', 'T').replace(',', '.') + 'Z').toISOString();
    const jail = (l.match(/\[(itdesk-[a-z]+)\]/) ?? [])[1];
    if (/ Ban /.test(l)) tl.push([t, 'Ngăn chặn (Fail2ban)', `Fail2ban chặn ${o.ip} (jail ${jail})`]);
    if (/ Unban /.test(l)) tl.push([t, 'Khôi phục', `Gỡ chặn ${o.ip} (jail ${jail})`]);
  }
  const deniedReq = waf.filter((x) => x.status === 403 && !x.blocked_by_waf);
  if (deniedReq.length) tl.push([deniedReq[0].time, 'Ngăn chặn (Fail2ban)', `Yêu cầu đầu tiên của ${o.ip} bị từ chối bởi danh sách chặn (tổng ${deniedReq.length} yêu cầu bị từ chối)`]);
  // Cảnh báo của GĐ4 (nếu đã chạy: node docker/detect/detect.mjs --out <thư mục sự cố>/evidence/detect-alerts.jsonl)
  const alertsFile = join(dir, 'evidence', 'detect-alerts.jsonl');
  const alerts = existsSync(alertsFile) ? readFileSync(alertsFile, 'utf8').split('\n').map(parseJson).filter(Boolean) : [];
  for (const a of alerts.filter((x) => x.ip === o.ip || targets.has(String(x.user))))
    tl.push([new Date(a.detectedAt).toISOString(), 'Phát hiện (cảnh báo GĐ4)', `${a.rule} - ${a.name} [${a.severity}], độ trễ ${a.latencyMs} ms`]);
  const ACT_VI = { user_unlocked: 'mở khóa', user_deactivated: 'vô hiệu hóa', user_activated: 'kích hoạt lại', password_reset: 'đặt lại mật khẩu', token_revoked: 'thu hồi phiên (JWT)' };
  for (const e of adminActs) {
    const phase = e.event === 'user_deactivated' ? 'Ngăn chặn (thủ công)' : e.event === 'user_unlocked' || e.event === 'user_activated' ? 'Khôi phục' : 'Loại bỏ';
    tl.push([e.time, phase, `${who(e.user_id)} ${ACT_VI[e.event]} tài khoản ${who(e.entity_id ?? e.user_id)} (từ IP ${e.ip})`]);
  }
  tl.sort((a, b) => a[0].localeCompare(b[0]));

  const banTime = tl.find((x) => x[2].startsWith('Fail2ban chặn'))?.[0];
  const startTime = tl[0]?.[0];
  const ttc = banTime && startTime ? ((Date.parse(banTime) - Date.parse(startTime)) / 1000).toFixed(1) : '?';
  const summary = {
    id, ip: o.ip, window_minutes: o.minutes, generated_at: new Date().toISOString(),
    waf_requests: waf.length, waf_blocked: wafBlocked.length, denied_by_blocklist: deniedReq.length,
    login_failed: appFails.length, accounts_locked: app.filter((e) => e.event === 'account_locked').length,
    fail2ban_bans: f2bForIp.filter((l) => / Ban /.test(l)).length, first_event: startTime, banned_at: banTime,
    seconds_to_contain: ttc,
  };
  writeFileSync(join(dir, 'evidence', 'summary.json'), JSON.stringify(summary, null, 2) + '\n');

  const tlMd = ['| Thời điểm (giờ VN) | Giai đoạn | Sự kiện |', '|---|---|---|',
    ...tl.map(([t, p, s]) => `| ${vnTime(t)} | ${p} | ${s.replace(/\|/g, '\\|')} |`)].join('\n');
  writeFileSync(join(dir, 'timeline.md'), `# Dòng thời gian ${id}\n\nTạo tự động bởi \`respond.mjs evidence\` lúc ${vnTime(Date.now())}.\n\n${tlMd}\n`);

  const reportPath = join(dir, 'bien-ban.md');
  if (!existsSync(reportPath)) {
    const tpl = readFileSync(join(root, 'docs', 'respond', 'bien-ban-mau.md'), 'utf8');
    const fill = {
      '{{ID}}': id, '{{IP}}': o.ip, '{{START}}': startTime ? vnTime(startTime) : '?', '{{BANNED}}': banTime ? vnTime(banTime) : '?',
      '{{TTC}}': ttc, '{{WAF_REQ}}': waf.length, '{{WAF_BLOCKED}}': wafBlocked.length, '{{DENIED}}': deniedReq.length,
      '{{LOGIN_FAILED}}': appFails.length, '{{LOCKED}}': summary.accounts_locked, '{{TIMELINE}}': tlMd,
      '{{GENERATED}}': vnTime(Date.now()),
    };
    writeFileSync(reportPath, Object.entries(fill).reduce((s, [k, v]) => s.split(k).join(String(v)), tpl));
    console.log(`Đã tạo bản nháp biên bản: ${reportPath} (điền các mục còn "<...>")`);
  } else console.log(`Biên bản đã có, không ghi đè: ${reportPath}`);
  console.log(`Bằng chứng: ${join(dir, 'evidence')}`);
  console.log(JSON.stringify(summary, null, 2));
}

// ------------------------------------------------------------------ main
const [cmd, ...rest] = process.argv.slice(2);
try {
  switch (cmd) {
    case 'status': cmdStatus(); break;
    case 'unban': cmdUnban(rest[0]); break;
    case 'disable-user': await cmdDisableUser(rest[0]); break;
    case 'enable-user': await cmdEnableUser(rest[0]); break;
    case 'attack': cmdAttack(rest[0]); break;
    case 'reset': // đưa lab về trạng thái sạch để diễn tập lại: gỡ mọi chặn, xóa bộ đếm vi phạm, mở khóa employee4
      try { f2b('unban', '--all'); } catch { /* chưa có IP nào */ }
      docker(['restart', C.f2b]);
      await new Promise((r) => setTimeout(r, 4000));
      await cmdEnableUser('employee4@itdesk.local');
      console.log('Lab sạch: không IP nào bị chặn, bộ đếm Fail2ban về 0. Đợi ~60 giây nếu vừa chạm giới hạn 10 lần/phút của /auth/*.');
      break;
    case 'evidence': cmdEvidence(rest[0], rest.slice(1)); break;
    default:
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  }
} catch (e) {
  console.error(`Lỗi: ${e.message}`);
  process.exitCode = 1;
}
