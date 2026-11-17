// Kiểm thử đơn vị bộ quy tắc R1-R7 và phần gửi Telegram (máy chủ giả cục bộ, không gửi ra Internet).
//   node --test docker/detect/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Detector, loadConfig, parseAppLine, parseWafLine, formatAlert } from '../rules.mjs';
import { sendTelegram, telegramConfig } from '../telegram.mjs';

const T0 = Date.parse('2026-11-17T10:00:00Z');
const app = (event, extra = {}, dt = 0) =>
  parseAppLine(JSON.stringify({ level: 30, time: new Date(T0 + dt * 1000).toISOString(), event, ip: '172.18.0.1', ...extra }));
const waf = (ip, dt, rules = ['942100', '949110']) =>
  parseWafLine(JSON.stringify({
    transaction: {
      client_ip: ip, time_stamp: new Date(T0 + dt * 1000).toUTCString().replace(',', '').replace(/(\w+) (\d+) (\w+) (\d+) (.*) GMT/, '$1 $3 $2 $5 $4'),
      is_interrupted: true,
      request: { method: 'GET', uri: '/api/tickets?q=%27%20OR%201%3D1--', headers: { Authorization: 'Bearer eyJTOKEN.BI.MAT' } },
      response: { http_code: 403 },
      messages: rules.map((id) => ({ details: { ruleId: id } })),
    },
  }));
const run = (events, cfg = loadConfig({})) => {
  const d = new Detector(cfg);
  return events.flatMap((e) => d.ingest(e));
};

test('R2: 5 lần đăng nhập sai trong cửa sổ -> 1 cảnh báo; 4 lần thì chưa', () => {
  const ev = (n) => Array.from({ length: n }, (_, i) => app('login_failed', { user_id: 9, reason: 'bad_password', email: 'a@itdesk.local' }, i));
  assert.equal(run(ev(4)).length, 0);
  const a = run(ev(5));
  assert.equal(a.length, 1);
  assert.equal(a[0].rule, 'R2');
  assert.equal(a[0].severity, 'CAO');
});

test('R2 KHÔNG đếm login_failed có reason=bad_current_password; R6 báo riêng mức TRUNG BÌNH', () => {
  const ev = Array.from({ length: 5 }, (_, i) => app('login_failed', { user_id: 9, reason: 'bad_current_password' }, i));
  const a = run(ev);
  assert.equal(a.filter((x) => x.rule === 'R2').length, 0);
  const r6 = a.filter((x) => x.rule === 'R6');
  assert.equal(r6.length, 1);
  assert.equal(r6[0].severity, 'TRUNG BÌNH');
  assert.match(r6[0].text, /Đổi mật khẩu sai nhiều lần/);
});

test('R2: các lần sai cách nhau quá cửa sổ thì không cảnh báo', () => {
  const ev = Array.from({ length: 5 }, (_, i) => app('login_failed', { user_id: 9, reason: 'bad_password' }, i * 100));
  assert.equal(run(ev).length, 0);
});

test('R3: account_locked ghi nguồn là ĐĂNG NHẬP hoặc ĐỔI MẬT KHẨU theo login_failed ngay trước', () => {
  const a1 = run([app('login_failed', { user_id: 7, reason: 'bad_password', attempts: 5 }, 0), app('account_locked', { user_id: 7 }, 0)]);
  assert.equal(a1.find((x) => x.rule === 'R3').source, 'ĐĂNG NHẬP sai nhiều lần');
  const a2 = run([app('login_failed', { user_id: 8, reason: 'bad_current_password', attempts: 5 }, 0), app('account_locked', { user_id: 8 }, 1)]);
  assert.match(a2.find((x) => x.rule === 'R3').text, /ĐỔI MẬT KHẨU/);
  const a3 = run([app('account_locked', { user_id: 99 }, 0)]);
  assert.equal(a3[0].source, 'không xác định');
});

test('R4: 5 lần forbidden_access -> TRUNG BÌNH', () => {
  const a = run(Array.from({ length: 5 }, (_, i) => app('forbidden_access', { user_id: 5, entity_id: '/api/admin/users', method: 'GET' }, i)));
  assert.equal(a.length, 1);
  assert.equal(a[0].rule, 'R4');
  assert.equal(a[0].severity, 'TRUNG BÌNH');
});

test('R5: mọi lần đổi vai trò đều cảnh báo; lên admin là NGHIÊM TRỌNG', () => {
  const a = run([
    app('role_changed', { user_id: 1, entity_id: 15, from: 'employee', to: 'agent' }, 0),
    app('role_changed', { user_id: 1, entity_id: 15, from: 'agent', to: 'admin' }, 1),
  ]);
  assert.deepEqual(a.map((x) => x.severity), ['CAO', 'NGHIÊM TRỌNG']);
});

test('R6: hai dạng rate_limited — theo IP (log JSON, có path) và quên mật khẩu theo email (có scope)', () => {
  const byIp = run(Array.from({ length: 3 }, (_, i) => app('rate_limited', { path: '/api/auth/login' }, i)));
  assert.equal(byIp.filter((x) => x.rule === 'R6').length, 1);
  assert.match(byIp[0].text, /429/);
  const byEmail = run([app('rate_limited', { scope: 'forgot_password_email', entity_id: 12, user_id: 12 }, 0)]);
  assert.equal(byEmail.length, 1);
  assert.match(byEmail[0].text, /Quên mật khẩu/);
});

test('R7: executable_content/content_mismatch cảnh báo ngay (CAO); type_or_extension chỉ khi lặp lại; too_large không cảnh báo', () => {
  assert.equal(run([app('upload_rejected', { user_id: 5, reason: 'executable_content' })])[0].severity, 'CAO');
  assert.equal(run([app('upload_rejected', { user_id: 5, reason: 'content_mismatch' })]).length, 1);
  assert.equal(run([app('upload_rejected', { reason: 'too_large' })]).length, 0);
  assert.equal(run(Array.from({ length: 2 }, (_, i) => app('upload_rejected', { reason: 'type_or_extension' }, i))).length, 0);
  assert.equal(run(Array.from({ length: 3 }, (_, i) => app('upload_rejected', { reason: 'type_or_extension' }, i)))[0].severity, 'TRUNG BÌNH');
});

test('R1: 5 yêu cầu bị WAF chặn trong 60 giây từ cùng IP; bỏ luật tổng hợp 949110; thời gian cách xa thì không', () => {
  const a = run(Array.from({ length: 5 }, (_, i) => waf('172.18.0.1', i)));
  assert.equal(a.length, 1);
  assert.equal(a[0].rule, 'R1');
  assert.match(a[0].text, /942100/);
  assert.doesNotMatch(a[0].text, /949110/);
  assert.equal(run(Array.from({ length: 5 }, (_, i) => waf('172.18.0.1', i * 30))).length, 0);
});

test('thời gian im lặng: cùng khóa không báo lại ngay; sau khi hết thì báo lại', () => {
  const burst = (t) => Array.from({ length: 5 }, (_, i) => app('login_failed', { user_id: 9, reason: 'bad_password' }, t + i));
  const d = new Detector(loadConfig({}));
  const n1 = [...burst(0), ...burst(10)].flatMap((e) => d.ingest(e)).length;
  assert.equal(n1, 1);
  const n2 = burst(200).flatMap((e) => d.ingest(e)).length;
  assert.equal(n2, 1);
});

test('ngưỡng đổi được bằng biến môi trường', () => {
  const cfg = loadConfig({ DETECT_R2_COUNT: '3' });
  const ev = Array.from({ length: 3 }, (_, i) => app('login_failed', { user_id: 9, reason: 'bad_password' }, i));
  assert.equal(run(ev, cfg).length, 1);
});

test('KHÔNG rò rỉ bí mật: cảnh báo từ log WAF không chứa Authorization/Bearer/token', () => {
  const a = run(Array.from({ length: 5 }, (_, i) => waf('172.18.0.1', i)));
  const msg = formatAlert(a[0]);
  assert.doesNotMatch(msg, /Bearer|eyJ|Authorization|TOKEN/i);
});

test('dòng log không liên quan hoặc hỏng bị bỏ qua', () => {
  assert.equal(parseAppLine('không phải JSON'), null);
  assert.equal(parseAppLine('{"event":"ticket_created"}'), null);
  assert.equal(parseWafLine('{"transaction":{"is_interrupted":false}}'), null);
});

test('Telegram: gửi đúng URL/nội dung tới máy chủ giả; thiếu cấu hình thì không gửi; lỗi mạng không ném ngoại lệ', async () => {
  const got = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (d) => (b += d));
    req.on('end', () => { got.push({ url: req.url, body: JSON.parse(b) }); res.end('{"ok":true}'); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const cfg = telegramConfig({ TELEGRAM_BOT_TOKEN: 'GIA:TOKEN', TELEGRAM_CHAT_ID: '123', TELEGRAM_API_BASE: base });
  assert.equal(cfg.enabled, true);
  const r = await sendTelegram('xin chào', cfg);
  assert.equal(r.ok, true);
  assert.equal(got[0].url, '/botGIA:TOKEN/sendMessage');
  assert.equal(got[0].body.chat_id, '123');
  assert.equal(got[0].body.text, 'xin chào');
  srv.close();

  assert.deepEqual(await sendTelegram('x', telegramConfig({})), { ok: false, skipped: true });
  const bad = await sendTelegram('x', { enabled: true, token: 'T', chatId: '1', base: 'http://127.0.0.1:1' });
  assert.equal(bad.ok, false);
  assert.doesNotMatch(JSON.stringify(bad), /bot/);
});
