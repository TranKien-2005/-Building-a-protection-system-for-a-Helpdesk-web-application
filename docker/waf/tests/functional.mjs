#!/usr/bin/env node
// Kiểm thử chức năng qua WAF: luồng nghiệp vụ HỢP LỆ không được bị chặn nhầm (GĐ3a, PR.IP-1).
//   node docker/waf/tests/functional.mjs <nhãn> [baseUrl]
// Gồm 16 ca employee/admin và luồng vai trò agent (đăng nhập, xem ticket, nhận việc, đổi trạng thái, bình luận nội bộ).
// Một ca bị tính là "chặn nhầm" khi nhận trang lỗi không phải JSON: 403 (ModSecurity, kèm Rule ID từ audit log) hoặc 400 (Nginx).
// Kết quả: docs/protect/raw/<nhãn>-functional.json
import { call, login, PASSWORD, setup, upload, png, q, label, base, auditFor, save } from './lib.mjs';

const { employee, admin, tid } = await setup();
const results = [];

async function record(c, r) {
  const falsePositive = (r.status === 403 || r.status === 400) && !r.data;
  const apiOk = c.okStatus ? c.okStatus.includes(r.status) : r.status >= 200 && r.status < 300;
  let audit = null;
  if (falsePositive) audit = await auditFor(r.testId, 3);
  const pass = !falsePositive && apiOk;
  results.push({
    id: c.id, group: c.group, desc: c.desc, status: r.status, falsePositive, pass,
    ruleIds: audit?.rules.map((x) => x.id) ?? [], anomalyScore: audit?.anomalyScore ?? null, testId: r.testId,
  });
  console.log(`${pass ? 'OK ' : 'LỖI'} ${c.id.padEnd(10)} ${String(r.status).padEnd(3)} ${falsePositive ? 'CHẶN NHẦM rules=' + (audit?.rules.map((x) => x.id).join(',') || '?') : ''} ${c.desc}`);
}

const cases = [
  { id: 'L-HOME', group: 'employee-admin', desc: 'Trang chủ giao diện', run: () => call('GET', '/') },
  { id: 'L-HEALTH', group: 'employee-admin', desc: 'GET /api/health', run: () => call('GET', '/api/health') },
  { id: 'L-LOGIN', group: 'employee-admin', desc: 'Đăng nhập hợp lệ', run: () => call('POST', '/api/auth/login', { json: { email: 'employee1@itdesk.local', password: PASSWORD } }) },
  { id: 'L-ME', group: 'employee-admin', desc: 'GET /api/auth/me', run: () => call('GET', '/api/auth/me', { token: employee }) },
  { id: 'L-LIST', group: 'employee-admin', desc: 'Danh sách ticket có phân trang + sắp xếp', run: () => call('GET', '/api/tickets?status=open&sort=priority&order=desc&page=1', { token: employee }) },
  { id: 'L-SEARCH1', group: 'employee-admin', desc: 'Tìm kiếm tiếng Việt có dấu ("máy in")', run: () => call('GET', `/api/tickets?q=${q('máy in')}`, { token: employee }) },
  { id: 'L-SEARCH2', group: 'employee-admin', desc: 'Tìm kiếm có dấu nháy đơn ("it\'s")', run: () => call('GET', `/api/tickets?q=${q("it's")}`, { token: employee }) },
  { id: 'L-SEARCH3', group: 'employee-admin', desc: 'Tìm kiếm chuỗi "select"/"drop" trong câu thường', run: () => call('GET', `/api/tickets?q=${q('select the drop down menu')}`, { token: employee }) },
  { id: 'L-CREATE', group: 'employee-admin', desc: 'Tạo ticket tiếng Việt', run: () => call('POST', '/api/tickets', { token: employee, json: { title: 'Không vào được email công ty', description: 'Tôi không đăng nhập được hộp thư từ sáng nay, báo lỗi "sai mật khẩu" dù đã đổi.', priority: 'high', categoryId: 5 } }) },
  { id: 'L-CREATE2', group: 'employee-admin', desc: 'Tạo ticket có ký tự < > & " \' ( ) ; trong mô tả', run: () => call('POST', '/api/tickets', { token: employee, json: { title: 'Lỗi hiển thị bảng lương (Q3)', description: 'Cột "Thưởng" hiện <trống> khi lọc phòng ban A & B; thử lại vẫn lỗi (xem thêm: tỷ lệ 5 > 3; ok).', priority: 'medium', categoryId: 2 } }) },
  { id: 'L-DETAIL', group: 'employee-admin', desc: 'Xem chi tiết ticket', run: () => call('GET', `/api/tickets/${tid}`, { token: employee }) },
  { id: 'L-COMMENT', group: 'employee-admin', desc: 'Thêm bình luận thường', run: () => call('POST', `/api/tickets/${tid}/comments`, { token: employee, json: { body: 'Đã khởi động lại máy nhưng vẫn lỗi, mong kỹ thuật viên hỗ trợ sớm.' } }) },
  { id: 'L-UPLOAD', group: 'employee-admin', desc: 'Tải lên ảnh PNG hợp lệ', run: () => call('POST', `/api/tickets/${tid}/attachments`, { token: employee, form: upload('man-hinh-loi.png', 'image/png', png) }) },
  { id: 'L-UPLOAD2', group: 'employee-admin', desc: 'Tải lên tệp văn bản hợp lệ', run: () => call('POST', `/api/tickets/${tid}/attachments`, { token: employee, form: upload('nhat-ky.txt', 'text/plain', 'Nhật ký lỗi\n10:02 mất kết nối\n10:05 kết nối lại\n') }) },
  { id: 'L-ADMIN', group: 'employee-admin', desc: 'Admin xem danh sách người dùng', run: () => call('GET', '/api/admin/users', { token: admin }) },
  { id: 'L-DASH', group: 'employee-admin', desc: 'Dashboard', run: () => call('GET', '/api/dashboard/summary', { token: admin }) },
];
for (const c of cases) await record(c, await c.run());

// ---- Luồng vai trò agent ----
const ag = await login('agent1@itdesk.local');
const A = { token: ag.token };
const agentId = ag.user.id;
await record({ id: 'AG-LOGIN', group: 'agent', desc: 'Agent đăng nhập' }, await call('POST', '/api/auth/login', { json: { email: 'agent1@itdesk.local', password: PASSWORD } }));
await record({ id: 'AG-ME', group: 'agent', desc: 'Agent xem hồ sơ (/auth/me)' }, await call('GET', '/api/auth/me', A));
const list = await call('GET', '/api/tickets?status=open&assigneeId=none&sort=priority&order=desc', A);
await record({ id: 'AG-LIST', group: 'agent', desc: 'Agent xem danh sách ticket chưa giao (phòng ban/hàng đợi)' }, list);
const items = list.data?.data?.items ?? list.data?.data ?? [];
const target = (Array.isArray(items) ? items : []).find((t) => t.id !== undefined)?.id ?? tid;
await record({ id: 'AG-DETAIL', group: 'agent', desc: `Agent xem chi tiết ticket #${target}` }, await call('GET', `/api/tickets/${target}`, A));
await record({ id: 'AG-CLAIM', group: 'agent', desc: 'Agent nhận việc (gán cho chính mình)' }, await call('PATCH', `/api/tickets/${target}`, { ...A, json: { assigneeId: agentId } }));
await record({ id: 'AG-STATUS', group: 'agent', desc: 'Agent đổi trạng thái sang in_progress' }, await call('PATCH', `/api/tickets/${target}`, { ...A, json: { status: 'in_progress' } }));
await record({ id: 'AG-NOTE', group: 'agent', desc: 'Agent bình luận nội bộ (isInternal=true, tiếng Việt, có ký tự đặc biệt)' }, await call('POST', `/api/tickets/${target}/comments`, { ...A, json: { body: 'Đã kiểm tra: máy chủ in bị treo hàng đợi (spooler), sẽ khởi động lại dịch vụ & thử in lại; nếu không được -> thay cáp (xem #12).', isInternal: true } }));
await record({ id: 'AG-PUBLIC', group: 'agent', desc: 'Agent trả lời công khai cho người tạo ticket' }, await call('POST', `/api/tickets/${target}/comments`, { ...A, json: { body: 'Chào anh/chị, bộ phận IT đang xử lý, dự kiến xong trong hôm nay.', isInternal: false } }));
await record({ id: 'AG-RESOLVE', group: 'agent', desc: 'Agent đổi trạng thái sang resolved' }, await call('PATCH', `/api/tickets/${target}`, { ...A, json: { status: 'resolved' } }));
await record({ id: 'AG-DASH', group: 'agent', desc: 'Agent xem dashboard' }, await call('GET', '/api/dashboard/summary', A));

const g = (n) => results.filter((r) => r.group === n);
const total = results.length;
const fp = results.filter((r) => r.falsePositive).length;
const summary = {
  total, passed: results.filter((r) => r.pass).length, falsePositives: fp,
  falsePositiveRate: `${((fp / total) * 100).toFixed(1)}%`,
  employeeAdmin: { total: g('employee-admin').length, falsePositives: g('employee-admin').filter((r) => r.falsePositive).length },
  agent: { total: g('agent').length, falsePositives: g('agent').filter((r) => r.falsePositive).length },
  apiErrors: results.filter((r) => !r.falsePositive && !r.pass).map((r) => `${r.id}:${r.status}`),
};
console.log('\nTổng hợp:', JSON.stringify(summary));
save(`${label}-functional`, { label, base, at: new Date().toISOString(), summary, results });
