// Thư viện dùng chung cho bộ kiểm thử WAF ITDesk (GĐ3a). Chỉ chạy với lab của dự án.
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

// Tham số: <nhãn> [baseUrl] và các cờ --tên [giá trị] (ví dụ --only A-SQLI2). Cờ không đổi hành vi mặc định.
const argv = process.argv.slice(2);
export const flags = {};
const positional = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    flags[argv[i].slice(2)] = next !== undefined && !next.startsWith('--') ? argv[++i] : true;
  } else positional.push(argv[i]);
}
export const label = positional[0] ?? 'run';
export const base = (positional[1] ?? 'http://localhost:8080').replace(/\/$/, '');
export const PASSWORD = process.env.SEED_PASSWORD ?? 'Lab#Itdesk2026';
export const WAF_CONTAINER = process.env.WAF_CONTAINER ?? 'itdesk-waf-1';
export const AUDIT_FILE = '/var/log/modsecurity/audit/audit.json';
// WAF_AUDIT=0 khi chạy không có WAF (không có container để đọc log)
export const useAudit = process.env.WAF_AUDIT !== '0';
const here = dirname(fileURLToPath(import.meta.url));
export const rawDir = resolve(here, '../../../docs/protect/raw');
export const q = encodeURIComponent;

export async function call(method, path, { token, json, headers = {}, form } = {}) {
  const testId = randomUUID();
  const h = { 'X-Test-Id': testId, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    h['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) body = form;
  try {
    const res = await fetch(base + path, { method, headers: h, body, redirect: 'manual' });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* trang lỗi HTML của WAF/Nginx */ }
    return { status: res.status, data, text, testId, headers: res.headers };
  } catch (e) {
    return { status: 0, data: null, text: String(e), testId };
  }
}

export async function login(email) {
  const r = await call('POST', '/api/auth/login', { json: { email, password: PASSWORD } });
  if (r.status !== 200) throw new Error(`Đăng nhập ${email} thất bại (${r.status}): ${r.text.slice(0, 120)}`);
  return { token: r.data.data.token, user: r.data.data.user };
}

export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export function upload(name, type, bytes) {
  const f = new FormData();
  f.append('file', new Blob([bytes], { type }), name);
  return f;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SCORING = /^(949|959|980)/; // luật tổng hợp điểm/ra quyết định của CRS, không phải luật phát hiện
const SEV_POINTS = { 2: 5, 3: 4, 4: 3, 5: 2 }; // CRITICAL/ERROR/WARNING/NOTICE

// Đọc audit log JSON của ModSecurity ngay sau yêu cầu, đối chiếu theo header X-Test-Id.
// Trả về null nếu không có bản ghi (yêu cầu không kích hoạt luật nào và không bị lỗi 4xx/5xx).
export async function auditFor(testId, tries = 3) {
  if (!useAudit) return null;
  for (let i = 0; i < tries; i++) {
    let out = '';
    try {
      out = execFileSync('docker', ['exec', WAF_CONTAINER, 'tail', '-n', '40', AUDIT_FILE], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    } catch { return null; }
    for (const line of out.split('\n').reverse()) {
      if (!line.includes(testId)) continue;
      let tx;
      try { tx = JSON.parse(line).transaction; } catch { continue; }
      return summarizeTx(tx);
    }
    await sleep(200);
  }
  return null;
}

// Tìm bản ghi MỚI NHẤT trong audit log mà URI chứa đoạn văn bản cho trước (so khớp sau khi giải mã %xx và dấu +),
// dùng cho yêu cầu gửi từ trình duyệt (không có X-Test-Id).
export function auditByUri(fragment, lines = 500) {
  const dec = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
  const want = dec(fragment).toLowerCase();
  let out = '';
  try {
    out = execFileSync('docker', ['exec', WAF_CONTAINER, 'tail', '-n', String(lines), AUDIT_FILE], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch { return null; }
  for (const line of out.split('\n').reverse()) {
    if (!line) continue;
    let tx;
    try { tx = JSON.parse(line).transaction; } catch { continue; }
    if (dec(tx.request?.uri ?? '').toLowerCase().includes(want)) return summarizeTx(tx);
  }
  return null;
}

function summarizeTx(tx) {
  const msgs = (tx.messages ?? []).map((m) => ({ id: m.details?.ruleId, message: m.message, severity: m.details?.severity, file: (m.details?.file ?? '').split('/').pop() }));
  const detect = msgs.filter((m) => m.id && !SCORING.test(m.id));
  const decision = msgs.find((m) => m.id === '949110');
  const fromMsg = decision?.message.match(/Total Score:\s*(\d+)/)?.[1];
  const score = fromMsg !== undefined ? Number(fromMsg) : detect.reduce((s, m) => s + (SEV_POINTS[m.severity] ?? 0), 0);
  return {
    uniqueId: tx.unique_id,
    time: tx.time_stamp,
    clientIp: tx.client_ip,
    method: tx.request?.method,
    uri: tx.request?.uri,
    userAgent: tx.request?.headers?.['User-Agent'] ?? tx.request?.headers?.['user-agent'],
    httpCode: tx.response?.http_code,
    interrupted: !!tx.is_interrupted,
    action: tx.is_interrupted ? 'deny' : 'pass',
    anomalyScore: score,
    rules: detect.map(({ id, message, severity, file }) => ({ id, message, severity, file })),
  };
}

// Tạo ticket hợp lệ dùng cho các ca bình luận/đính kèm
export async function setup() {
  const employee = (await login('employee1@itdesk.local')).token;
  const admin = (await login('admin@itdesk.local')).token;
  const created = await call('POST', '/api/tickets', {
    token: employee,
    json: { title: 'Kiểm thử WAF - máy in hết mực', description: 'Máy in tầng 2 báo hết mực, cần thay hộp mực.', priority: 'low', categoryId: 1 },
  });
  return { employee, admin, tid: created.data?.data?.id ?? 1 };
}

export function save(name, payload) {
  mkdirSync(rawDir, { recursive: true });
  const f = resolve(rawDir, `${name}.json`);
  writeFileSync(f, JSON.stringify(payload, null, 2));
  console.log('Đã ghi', f);
}
