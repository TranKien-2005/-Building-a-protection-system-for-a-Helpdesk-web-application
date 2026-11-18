#!/usr/bin/env node
// GĐ5 - Tạo SỰ CỐ MẪU trong lab để diễn tập ứng phó. Chạy BÊN TRONG container "máy kiểm thử" ở mạng Docker của lab
// (gọi qua: node docker/respond/respond.mjs attack <login|waf>). Đích CỐ ĐỊNH là WAF của lab (http://waf:8080),
// không nhận địa chỉ khác. Dùng tài khoản demo (dữ liệu giả); yêu cầu giống bộ kiểm thử WAF/Detect đã có.
//   login : đăng nhập sai liên tục vào employee4 -> app khóa tài khoản, Fail2ban (itdesk-login) chặn IP
//   waf   : gửi yêu cầu kiểu SQL injection -> WAF chặn từng yêu cầu, Fail2ban (itdesk-waf) chặn IP
// Sau đó gửi yêu cầu HỢP LỆ (/api/health) để chứng minh IP đã bị chặn hoàn toàn (403).
import { networkInterfaces } from 'node:os';

const BASE = 'http://waf:8080';
const kind = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = () => new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false });
const ip = Object.values(networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address;

async function req(method, path, json) {
  const res = await fetch(BASE + path, {
    method,
    headers: json ? { 'Content-Type': 'application/json' } : {},
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  let note = '';
  try { note = JSON.parse(text)?.error?.message ?? ''; } catch { note = /403 Forbidden/.test(text) ? '403 Forbidden (trang của Nginx/WAF)' : ''; }
  return { status: res.status, note };
}

console.log(`Máy kiểm thử (container) IP: ${ip}  ->  đích: ${BASE}`);
console.log(`Kịch bản: ${kind}\n`);

if (kind === 'login') {
  // Dừng sớm khi đã bị chặn (2 lần 403 liên tiếp); tối đa 9 lần để không chạm giới hạn 10 lần/phút của /auth/*
  let blocked = 0;
  for (let i = 1; i <= 9 && blocked < 2; i++) {
    const r = await req('POST', '/api/auth/login', { email: 'employee4@itdesk.local', password: `Doan-sai-${i}` });
    blocked = r.status === 403 ? blocked + 1 : 0;
    console.log(`${t()}  Đăng nhập sai lần ${i}: HTTP ${r.status}  ${r.status === 403 ? '=> IP ĐÃ BỊ CHẶN (Fail2ban)' : r.note}`);
    await sleep(2000);
  }
} else if (kind === 'waf') {
  const probes = ["' OR 1=1--", "1 UNION SELECT password_hash FROM users", '<script>alert(1)</script>', '../../etc/passwd',
    "admin'--", '1;DROP TABLE tickets', '<img src=x onerror=alert(1)>'];
  for (const [i, p] of probes.entries()) {
    const r = await req('GET', `/api/tickets?q=${encodeURIComponent(p)}`);
    console.log(`${t()}  Yêu cầu tấn công ${i + 1}: HTTP ${r.status}  ${r.note}`);
    await sleep(1000);
  }
} else {
  console.error('Dùng: login | waf');
  process.exit(2);
}

console.log('\nChờ 4 giây rồi thử yêu cầu HỢP LỆ từ cùng IP...');
await sleep(4000);
for (let i = 1; i <= 3; i++) {
  const r = await req('GET', '/api/health');
  console.log(`${t()}  GET /api/health lần ${i}: HTTP ${r.status}  ${r.status === 403 ? '=> IP ĐÃ BỊ CHẶN' : ''}`);
  await sleep(1000);
}
