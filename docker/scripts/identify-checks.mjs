#!/usr/bin/env node
// GĐ2 Identify - kiểm tra cấu hình và phân quyền (chỉ gọi HTTP hợp lệ tới lab, không sửa mã).
// Dùng:  node docker/scripts/identify-checks.mjs <baseline|hardened> [baseUrl]
// Kết quả: docs/identify/scans/<mode>/checks.json  (đầu vào cho docs/identify/manual-checks.md)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2] || 'baseline';
const ORIGIN = process.argv[3] || 'http://localhost:8080';
const API = ORIGIN + '/api';
const PW = process.env.SEED_PASSWORD || 'Lab#Itdesk2026'; // mật khẩu seed của lab (giả)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'docs/identify/scans', mode);
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const add = (id, name, status, evidence) => { results.push({ id, name, status, evidence }); console.log(`[${status}] ${id} ${name}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = new Date().toISOString();

// Điều tiết để không tự chạm rate limit (auth 10/phút, chung 120/phút) ngoài phần thử rate limit.
const stamps = { auth: [], gen: [] };
async function pace(kind, max) {
  const now = Date.now();
  stamps[kind] = stamps[kind].filter((t) => now - t < 61000);
  if (stamps[kind].length >= max) await sleep(61000 - (now - stamps[kind][0]) + 200);
  stamps[kind].push(Date.now());
}
async function req(method, p, { token, body, headers = {}, raw, paced = true } = {}) {
  if (paced) await pace(p.startsWith('/auth') ? 'auth' : 'gen', p.startsWith('/auth') ? 7 : 100);
  const h = { ...headers };
  if (token) h.Authorization = 'Bearer ' + token;
  let payload = raw;
  if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(p.startsWith('http') ? p : API + p, { method, headers: h, body: payload });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = null; }
  return { status: r.status, headers: r.headers, text, json };
}
const login = async (email, password = PW) => {
  const r = await req('POST', '/auth/login', { body: { email, password } });
  return { ...r, token: r.json?.data?.token, user: r.json?.data?.user };
};
const trunc = (s, n = 160) => String(s).replace(/\s+/g, ' ').slice(0, n);

// ---- 1. Header bảo mật ----
{
  const r = await req('GET', ORIGIN + '/', { paced: false });
  const need = ['content-security-policy', 'strict-transport-security', 'x-frame-options', 'x-content-type-options', 'referrer-policy'];
  const have = need.filter((h) => r.headers.get(h));
  const leak = ['x-powered-by', 'server'].filter((h) => r.headers.get(h)).map((h) => `${h}: ${r.headers.get(h)}`);
  add('D1a', 'Header bảo mật (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy) trên trang web',
    have.length === need.length ? 'Pass' : 'Fail', `Có ${have.length}/5: ${have.join(', ') || 'không có'}; thiếu: ${need.filter((h) => !have.includes(h)).join(', ') || 'không'}`);
  const a = await req('GET', '/health', { paced: false });
  const haveApi = need.filter((h) => a.headers.get(h));
  add('D1b', 'Header bảo mật trên phản hồi API (/api/health)', haveApi.length === need.length ? 'Pass' : 'Fail', `Có ${haveApi.length}/5: ${haveApi.join(', ') || 'không có'}`);
  const leakApi = ['x-powered-by', 'server'].filter((h) => a.headers.get(h)).map((h) => `${h}: ${a.headers.get(h)}`);
  add('D1c', 'Không lộ header X-Powered-By / Server (web + API)', leak.length + leakApi.length === 0 ? 'Pass' : 'Fail', `web: ${leak.join('; ') || 'không'}; api: ${leakApi.join('; ') || 'không'}`);
}

// ---- 2. CORS ----
{
  const evil = 'http://evil.example';
  const r = await req('GET', '/health', { headers: { Origin: evil }, paced: false });
  const acao = r.headers.get('access-control-allow-origin');
  const pre = await req('OPTIONS', '/tickets', { headers: { Origin: evil, 'Access-Control-Request-Method': 'GET' }, paced: false });
  const acao2 = pre.headers.get('access-control-allow-origin');
  const bad = acao === '*' || acao === evil || acao2 === '*' || acao2 === evil;
  add('D2', 'CORS: Origin lạ không được cho phép', bad ? 'Fail' : 'Pass', `GET: ACAO=${acao ?? '(không có)'}; preflight ${pre.status}: ACAO=${acao2 ?? '(không có)'}`);
}

// ---- 3. Thông báo lỗi ----
{
  const a = await req('GET', '/khong-ton-tai', { paced: false });
  const b = await req('POST', '/auth/login', { raw: '{"email": ', headers: { 'Content-Type': 'application/json' }, paced: false });
  const leakRe = /(stack|at\s+\S+\s+\(|node_modules|\/app\/|\.js:\d+|SyntaxError|pg_|select\s)/i;
  const leaked = leakRe.test(a.text) || leakRe.test(b.text);
  add('D3', 'Thông báo lỗi không lộ chi tiết nội bộ (stack, đường dẫn, SQL)', leaked ? 'Fail' : 'Pass',
    `404: ${a.status} ${trunc(a.text, 120)} | JSON sai: ${b.status} ${trunc(b.text, 160)}`);
}

// ---- 4. Endpoint tài liệu/quản trị ----
{
  const found = [];
  for (const p of ['/api/docs', '/api/docs/', '/api/openapi.json', '/api/swagger.json', '/api-docs', '/api/health']) {
    const r = await req('GET', ORIGIN + p, { paced: false });
    found.push(`${p}→${r.status}`);
  }
  const docsOpen = found.some((x) => /^\/api\/docs\/?→200/.test(x) || /openapi|swagger|api-docs/.test(x) && /→200/.test(x));
  add('D4a', 'Swagger/OpenAPI không công khai', docsOpen ? 'Fail' : 'Pass', found.join('; '));
  const h = await req('GET', '/health', { paced: false });
  add('D4b', '/api/health không lộ thông tin nhạy cảm (phiên bản, đường dẫn, cấu hình)', /version|env|database_url|secret|node/i.test(h.text) ? 'Fail' : 'Pass', trunc(h.text, 200));
}

// ---- 5. Đăng nhập 3 vai trò + JWT ----
const acct = { employee: 'employee1@itdesk.local', agent: 'agent1@itdesk.local', admin: 'admin@itdesk.local' };
const S = {};
for (const [role, email] of Object.entries(acct)) {
  const r = await login(email);
  S[role] = { token: r.token, user: r.user };
  if (!r.token) { add('D0', `Đăng nhập ${role}`, 'Fail', `HTTP ${r.status} ${trunc(r.text)}`); }
}
if (!S.admin.token) { console.error('Không đăng nhập được admin, dừng.'); fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(results, null, 2)); process.exit(1); }
{
  const dec = (t) => { const [h, p] = t.split('.'); const f = (x) => JSON.parse(Buffer.from(x, 'base64url').toString()); return { header: f(h), payload: f(p) }; };
  const d = dec(S.employee.token);
  const life = d.payload.exp - d.payload.iat;
  const days = (life / 86400).toFixed(2);
  const fields = Object.keys(d.payload).join(', ');
  const sensitive = Object.keys(d.payload).filter((k) => /pass|hash|secret|email/i.test(k));
  const ok = life <= 3600 && d.header.alg === 'HS256' && sensitive.length === 0;
  add('D7', 'JWT: thuật toán HS256, hạn ≤ 1 giờ, payload không chứa dữ liệu nhạy cảm', ok ? 'Pass' : 'Fail',
    `header=${JSON.stringify(d.header)}; trường payload: ${fields}; hạn = ${life}s (${days} ngày); trường nhạy cảm: ${sensitive.join(',') || 'không'}`);
}

// ---- 6. Ma trận phân quyền ----
const me = {}; for (const r of Object.keys(S)) me[r] = S[r].user;
const list = await req('GET', '/tickets?pageSize=100', { token: S.admin.token });
const all = list.json?.data || [];
const emp = me.employee, ag = me.agent;
const canSee = (role, t) => {
  if (role === 'admin') return true;
  if (role === 'employee') return t.requester?.id === emp.id;
  const mine = t.assignee?.id === ag.id;
  if (t.isConfidential) return mine;
  return t.department?.id === ag.department?.id || !t.assignee || mine;
};
const pick = [];
const addPick = (t) => { if (t && !pick.find((x) => x.id === t.id)) pick.push(t); };
all.filter((t) => t.isConfidential).forEach(addPick);
addPick(all.find((t) => t.requester?.id === emp.id && !t.isConfidential));
addPick(all.find((t) => t.requester?.id !== emp.id && !t.isConfidential && t.department?.id !== ag.department?.id && t.assignee && t.assignee.id !== ag.id));
addPick(all.find((t) => t.requester?.id !== emp.id && !t.isConfidential && t.department?.id === ag.department?.id));
addPick(all.find((t) => t.requester?.id !== emp.id && !t.isConfidential && !t.assignee));
addPick(all.find((t) => t.assignee?.id === ag.id && !t.isConfidential));
const rows = [];
const want = (r, got, exp) => { rows.push({ ...r, got, exp, ok: got === exp }); };
const E = (code200, code403) => ({ employee: code200 ? 200 : code403, agent: null, admin: null });
const staticEp = [
  ['GET', '/auth/me', { employee: 200, agent: 200, admin: 200 }],
  ['GET', '/categories', { employee: 200, agent: 200, admin: 200 }],
  ['GET', '/agents', { employee: 403, agent: 200, admin: 200 }],
  ['GET', '/tickets', { employee: 200, agent: 200, admin: 200 }],
  ['GET', '/dashboard/summary', { employee: 200, agent: 200, admin: 200 }],
  ['GET', '/admin/users', { employee: 403, agent: 403, admin: 200 }],
  ['GET', '/admin/departments', { employee: 403, agent: 403, admin: 200 }],
  ['GET', '/admin/categories', { employee: 403, agent: 403, admin: 200 }],
  ['GET', '/admin/audit-logs?pageSize=1', { employee: 403, agent: 403, admin: 200 }],
  ['POST', '/admin/users', { employee: 403, agent: 403, admin: null }], // admin: bỏ qua (không tạo dữ liệu)
  ['PATCH', '/admin/users/1', { employee: 403, agent: 403, admin: null }],
  ['POST', '/admin/users/1/unlock', { employee: 403, agent: 403, admin: null }],
  ['POST', '/admin/departments', { employee: 403, agent: 403, admin: null }],
  ['POST', '/admin/categories', { employee: 403, agent: 403, admin: null }],
];
for (const [m, p, exp] of staticEp) for (const role of ['employee', 'agent', 'admin']) {
  if (exp[role] === null) continue;
  const r = await req(m, p, { token: S[role].token, body: m === 'GET' ? undefined : {} });
  want({ role, ep: `${m} /api${p}` }, r.status, exp[role]);
}
for (const t of pick) for (const role of ['employee', 'agent', 'admin']) {
  const tag = `${t.code}${t.isConfidential ? ' (mật)' : ''}`;
  const exp = canSee(role, t) ? 200 : 404;
  const g = await req('GET', `/tickets/${t.id}`, { token: S[role].token });
  want({ role, ep: `GET /api/tickets/${tag}` }, g.status, exp);
  const c = await req('GET', `/tickets/${t.id}/comments`, { token: S[role].token });
  want({ role, ep: `GET /api/tickets/${tag}/comments` }, c.status, exp);
}
// Ticket mật không được lộ trong danh sách
for (const role of ['employee', 'agent']) {
  const l = await req('GET', '/tickets?pageSize=100', { token: S[role].token });
  const leaked = (l.json?.data || []).filter((t) => t.isConfidential && !canSee(role, t));
  want({ role, ep: 'Danh sách /tickets không chứa ticket mật ngoài quyền' }, leaked.length, 0);
}
// Employee không được sửa priority/assignee của ticket mình
{
  const own = all.find((t) => t.requester?.id === emp.id && !t.isConfidential && t.status !== 'closed');
  if (own) { const r = await req('PATCH', `/tickets/${own.id}`, { token: S.employee.token, body: { priority: 'urgent' } }); want({ role: 'employee', ep: `PATCH /api/tickets/${own.code} đổi priority` }, r.status, 403); }
}
const fails = rows.filter((r) => !r.ok);
add('D6', `Ma trận phân quyền (${rows.length} yêu cầu: employee/agent/admin)`, fails.length === 0 ? 'Pass' : 'Fail',
  fails.length === 0 ? 'Mọi mã trả về khớp ma trận quyền' : `${fails.length} sai lệch: ` + fails.slice(0, 12).map((f) => `[${f.role}] ${f.ep} nhận ${f.got}, mong đợi ${f.exp}`).join(' | '));
fs.writeFileSync(path.join(OUT, 'permission-matrix.json'), JSON.stringify(rows, null, 2));

// ---- 8. Upload ----
{
  const mine = await req('POST', '/tickets', { token: S.employee.token, body: { title: '[IDENTIFY] Kiểm tra upload', description: 'Dữ liệu giả để kiểm tra upload', priority: 'low', categoryId: (await req('GET', '/categories', { token: S.employee.token })).json?.data?.[0]?.id } });
  const tid = mine.json?.data?.id;
  const up = async (name, type, content) => {
    const fd = new FormData(); fd.append('file', new Blob([content], { type }), name);
    return req('POST', `/tickets/${tid}/attachments`, { token: S.employee.token, raw: fd });
  };
  const bad = await up('chay.exe', 'application/x-msdownload', 'MZ-fake');
  const html = await up('trang.html', 'text/html', '<b>x</b>');
  const spoof = await up('tep.txt.exe', 'text/plain', 'giả mạo đuôi');
  const big = await up('lon.txt', 'text/plain', 'a'.repeat(21 * 1024 * 1024));
  const ok = await up('hop-le.txt', 'text/plain', 'tệp hợp lệ của lab');
  add('D8a', 'Upload: loại tệp không được phép (.exe, .html) bị từ chối', [bad.status, html.status].every((s) => s === 415 || s === 400) ? 'Pass' : 'Fail', `.exe→${bad.status}; .html→${html.status}; "tep.txt.exe" (khai MIME text/plain)→${spoof.status}`);
  add('D8b', 'Upload: tệp vượt dung lượng bị từ chối (thử 21 MB)', big.status === 413 ? 'Pass' : 'Fail', `21 MB→${big.status} ${trunc(big.text, 100)}`);
  add('D8c', 'Upload: tệp hợp lệ được chấp nhận', ok.status === 201 ? 'Pass' : 'Fail', `hop-le.txt→${ok.status} (tên lưu trên đĩa kiểm tra riêng bằng docker exec, xem README scans)`);
}

// ---- 9. Chính sách mật khẩu (tài khoản demo employee10) ----
{
  const e10 = 'employee10@itdesk.local';
  const l = await login(e10);
  const cands = [['abc', 'quá ngắn'], ['abcdefgh', '8 ký tự, thường'], ['Abcdefgh1', '9 ký tự, đủ loại'], ['abcdefghijk', '11 ký tự, không phức tạp']];
  const out = []; let cur = PW;
  for (const [pw, d] of cands) {
    const r = await req('POST', '/auth/change-password', { token: l.token, body: { currentPassword: cur, newPassword: pw } });
    out.push(`${d} (${pw.length}) → ${r.status}`);
    if (r.status === 200) { const b = await req('POST', '/auth/change-password', { token: l.token, body: { currentPassword: pw, newPassword: PW } }); cur = b.status === 200 ? PW : pw; }
  }
  const accepted = out.filter((x) => x.endsWith('200')).length;
  add('D9', 'Chính sách mật khẩu: từ chối mật khẩu ngắn/yếu (đã khôi phục mật khẩu demo)', accepted === 0 ? 'Pass' : 'Fail', out.join('; ') + (cur === PW ? '' : ' | CẢNH BÁO: chưa khôi phục được mật khẩu employee10'));
}

// ---- 5. Rate limit + khóa tài khoản (làm cuối) ----
let lockUserId = null;
{
  const victim = 'employee9@itdesk.local';
  const users = await req('GET', '/admin/users?pageSize=100', { token: S.admin.token });
  lockUserId = users.json?.data?.find((u) => u.email === victim)?.id;
  const codes = []; let first429 = null, first423 = null; const t1 = Date.now();
  await sleep(61500); // làm sạch cửa sổ giới hạn
  for (let i = 1; i <= 12; i++) {
    const r = await req('POST', '/auth/login', { body: { email: victim, password: 'sai-mat-khau-' + i }, paced: false });
    codes.push(r.status);
    if (r.status === 429 && !first429) first429 = i;
    if (r.status === 423 && !first423) first423 = i;
  }
  add('D5a', 'Giới hạn tần suất: đăng nhập sai liên tiếp bị 429 (tối đa 12 lần thử)', first429 ? 'Pass' : 'Fail', `Mã trả về lần 1..12: ${codes.join(',')}; 429 bắt đầu ở lần ${first429 ?? 'không có'}`);
  add('D5b', 'Khóa tài khoản sau nhiều lần sai (423)', first423 ? 'Pass' : 'Fail', `423 bắt đầu ở lần ${first423 ?? 'không có'} (ngưỡng cấu hình: ${mode === 'baseline' ? '1000' : '5'})`);
  const lockedNow = (await req('GET', '/admin/users?pageSize=100', { token: S.admin.token })).json?.data?.find((u) => u.email === victim);
  if (lockedNow?.isLocked && lockUserId) {
    const u = await req('POST', `/admin/users/${lockUserId}/unlock`, { token: S.admin.token });
    add('D5c', 'Admin mở khóa tài khoản qua API', u.status === 200 ? 'Pass' : 'Fail', `POST /api/admin/users/${lockUserId}/unlock → ${u.status}`);
  } else add('D5c', 'Admin mở khóa tài khoản qua API', 'Info', 'Không có tài khoản bị khóa nên không cần mở khóa');
  await sleep(61500);
  const ok = await login(victim); // xác nhận tài khoản demo dùng lại được
  add('D5d', 'Tài khoản demo đăng nhập lại được sau thử nghiệm', ok.token ? 'Pass' : 'Fail', `HTTP ${ok.status}`);
}

// ---- 10. Ghi log ----
{
  const actions = ['login_failed', 'account_locked', 'forbidden_access', 'password_changed', 'attachment_uploaded', 'login_success'];
  const counts = {};
  for (const a of actions) {
    const r = await req('GET', `/admin/audit-logs?action=${a}&from=${encodeURIComponent(t0)}&pageSize=1`, { token: S.admin.token });
    counts[a] = r.json?.meta?.total ?? `HTTP ${r.status}`;
  }
  const missing = ['login_failed', 'forbidden_access', 'password_changed', 'attachment_uploaded', 'login_success'].filter((a) => !(counts[a] > 0));
  add('D10', 'Sự kiện bảo mật được ghi vào audit_logs trong lần chạy này', missing.length === 0 ? 'Pass' : 'Fail', `Số bản ghi từ ${t0}: ` + Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ') + (missing.length ? `; thiếu: ${missing.join(',')}` : ''));
}

fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify({ mode, startedAt: t0, finishedAt: new Date().toISOString(), results }, null, 2));
console.log(`\nXong: ${results.filter((r) => r.status === 'Pass').length} Pass, ${results.filter((r) => r.status === 'Fail').length} Fail. Ghi vào ${OUT}`);
