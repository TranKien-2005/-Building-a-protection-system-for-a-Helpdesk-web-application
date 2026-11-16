#!/usr/bin/env node
// Đo độ trễ GET /api/health và GET /api/tickets (50 yêu cầu tuần tự, sau 5 yêu cầu khởi động).
//   node docker/waf/tests/latency.mjs <nhãn> [baseUrl]     Kết quả: docs/protect/raw/<nhãn>-latency.json
// Chạy 2 lần: không WAF (chỉ docker-compose.yml) và có WAF (thêm docker-compose.waf.yml), cùng cấu hình app.
import { login, label, base, save } from './lib.mjs';

const N = 50, WARM = 5;
const { token } = await login('employee1@itdesk.local');
async function measure(path, auth) {
  const t = [];
  for (let i = 0; i < N + WARM; i++) {
    const s = performance.now();
    const res = await fetch(base + path, { headers: auth ? { Authorization: `Bearer ${token}` } : {} });
    await res.arrayBuffer();
    const ms = performance.now() - s;
    if (res.status !== 200) throw new Error(`${path} -> ${res.status}`);
    if (i >= WARM) t.push(ms);
  }
  const sorted = [...t].sort((a, b) => a - b);
  const r = (x) => Math.round(x * 100) / 100;
  return { n: t.length, meanMs: r(t.reduce((a, b) => a + b, 0) / t.length), medianMs: r(sorted[Math.floor(t.length / 2)]), p95Ms: r(sorted[Math.floor(t.length * 0.95) - 1]), minMs: r(sorted[0]), maxMs: r(sorted.at(-1)) };
}
const out = { label, base, at: new Date().toISOString(), health: await measure('/api/health', false), tickets: await measure('/api/tickets?page=1', true) };
console.log(JSON.stringify(out, null, 1));
save(`${label}-latency`, out);
