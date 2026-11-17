#!/usr/bin/env node
// GĐ4 - Tạo SỰ KIỆN ĐÁNG NGỜ TRONG LAB để kiểm tra bộ cảnh báo (DE.AE-2). Chỉ chạy với hệ thống lab của dự án.
//   node docker/detect/trigger-events.mjs <r1|r2|r4|r5|r6|r7|all> [baseUrl]     (mặc định http://localhost:8080)
// Dùng tài khoản demo (dữ liệu giả) và các yêu cầu giống bộ kiểm thử WAF; từ chối chạy nếu địa chỉ không phải máy cục bộ.
// Mỗi kịch bản in thời điểm gửi yêu cầu cuối cùng để đối chiếu với thời điểm cảnh báo. Hardened giới hạn /auth/* 10 lần/phút/IP:
// khi chạy `all`, script tự nghỉ giữa các kịch bản có đăng nhập.
const [scenario = 'all', baseArg = 'http://localhost:8080'] = process.argv.slice(2);
const base = baseArg.replace(/\/$/, '');
const host = new URL(base).hostname;
if (!['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(host)) {
  console.error('Từ chối: chỉ chạy với lab cục bộ (localhost/127.0.0.1).');
  process.exit(2);
}
const PASSWORD = process.env.SEED_PASSWORD ?? 'Lab#Itdesk2026';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString().slice(11, 23);
const log = (m) => console.log(`${stamp()} ${m}`);

async function api(method, path, { token, json, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  else if (form) body = form;
  const res = await fetch(base + path, { method, headers, body });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* trang lỗi HTML của WAF */ }
  return { status: res.status, data };
}
const login = async (email, password = PASSWORD) => {
  const r = await api('POST', '/api/auth/login', { json: { email, password } });
  return { status: r.status, token: r.data?.data?.token, user: r.data?.data?.user };
};

const scenarios = {
  // R1: nhiều yêu cầu bị WAF chặn từ cùng IP (cần chạy qua WAF)
  async r1() {
    for (let i = 1; i <= 6; i++) {
      const r = await api('GET', '/api/tickets?q=%27%20OR%201%3D1--');
      log(`R1 yêu cầu ${i}: HTTP ${r.status}`);
    }
  },
  // R2 + R3 (+ R6 theo IP nếu vượt 10/phút): dò mật khẩu một tài khoản thử nghiệm rồi để nó bị khóa; sau đó mở khóa
  async r2() {
    for (let i = 1; i <= 6; i++) {
      const r = await login('employee4@itdesk.local', 'Sai-mat-khau-123');
      log(`R2 đăng nhập sai lần ${i}: HTTP ${r.status}`);
    }
    const admin = await login('admin@itdesk.local');
    const users = await api('GET', '/api/admin/users?pageSize=100', { token: admin.token });
    const list = users.data?.data?.items ?? users.data?.data ?? [];
    const u = list.find((x) => x.email === 'employee4@itdesk.local');
    if (u) log(`Mở khóa employee4: HTTP ${(await api('POST', `/api/admin/users/${u.id}/unlock`, { token: admin.token })).status}`);
  },
  // R4: người dùng thường gọi API quản trị nhiều lần -> 403
  async r4() {
    const e = await login('employee3@itdesk.local');
    for (let i = 1; i <= 6; i++) log(`R4 gọi /api/admin/users lần ${i}: HTTP ${(await api('GET', '/api/admin/users', { token: e.token })).status}`);
  },
  // R5: đổi vai trò một người dùng thử nghiệm rồi đổi lại
  async r5() {
    const admin = await login('admin@itdesk.local');
    const users = await api('GET', '/api/admin/users?pageSize=100', { token: admin.token });
    const list = users.data?.data?.items ?? users.data?.data ?? [];
    const u = list.find((x) => x.email === 'employee2@itdesk.local');
    if (!u) return log('Không tìm thấy employee2');
    log(`R5 đổi employee2 -> agent: HTTP ${(await api('PATCH', `/api/admin/users/${u.id}`, { token: admin.token, json: { role: 'agent' } })).status}`);
    await sleep(1500);
    log(`R5 đổi lại employee2 -> employee: HTTP ${(await api('PATCH', `/api/admin/users/${u.id}`, { token: admin.token, json: { role: 'employee' } })).status}`);
  },
  // R6: đổi mật khẩu sai 3 lần (mật khẩu hiện tại sai) + quên mật khẩu 4 lần cho cùng một email
  async r6() {
    const e = await login('employee6@itdesk.local');
    for (let i = 1; i <= 3; i++) {
      const r = await api('POST', '/api/auth/change-password', { token: e.token, json: { currentPassword: 'Sai-mat-khau-123', newPassword: 'Mat-khau-moi-Lab-2026' } });
      log(`R6 đổi mật khẩu sai lần ${i}: HTTP ${r.status}`);
    }
    for (let i = 1; i <= 4; i++) {
      const r = await api('POST', '/api/auth/forgot-password', { json: { email: 'employee5@itdesk.local' } });
      log(`R6 quên mật khẩu lần ${i} (employee5): HTTP ${r.status}`);
    }
    await login('employee6@itdesk.local'); // đăng nhập đúng để xóa bộ đếm khóa
  },
  // R7: tải lên tệp .txt chứa thẻ mở PHP vô hại -> ứng dụng từ chối
  async r7() {
    const e = await login('employee1@itdesk.local');
    const t = await api('POST', '/api/tickets', { token: e.token, json: { title: 'Kiểm thử Detect R7', description: 'Ticket thử nghiệm cảnh báo tải lên tệp bị từ chối (lab).', priority: 'low', categoryId: 5 } });
    const id = t.data?.data?.id;
    if (!id) return log(`Không tạo được ticket thử: HTTP ${t.status}`);
    const f = new FormData();
    f.append('file', new Blob(['<?php /* ITDESK TEST PAYLOAD */ ?>'], { type: 'text/plain' }), 'ghichu.txt');
    log(`R7 tải lên tệp chứa thẻ PHP: HTTP ${(await api('POST', `/api/tickets/${id}/attachments`, { token: e.token, form: f })).status}`);
  },
};

const order = ['r1', 'r4', 'r5', 'r7', 'r6', 'r2'];
const run = scenario === 'all' ? order : [scenario];
for (const [i, s] of run.entries()) {
  if (!scenarios[s]) { console.error(`Kịch bản không hợp lệ: ${s}. Dùng r1|r2|r4|r5|r6|r7|all`); process.exit(2); }
  if (i > 0) { log('Nghỉ 65 giây để không chạm giới hạn tần suất đăng nhập...'); await sleep(65_000); }
  log(`=== Kịch bản ${s.toUpperCase()} ===`);
  await scenarios[s]();
}
log('Xong. Xem cảnh báo ở cửa sổ detect.mjs và trên Telegram.');
