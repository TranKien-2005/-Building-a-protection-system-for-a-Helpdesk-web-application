#!/usr/bin/env node
// In dạng dễ đọc bản ghi audit log ModSecurity của MỘT yêu cầu (dùng để demo).
//   node docker/waf/tests/show-audit.mjs --last              ca vừa chạy bằng detection.mjs --only
//   node docker/waf/tests/show-audit.mjs --id <uuid>         mã X-Test-Id in ra ở dòng kết quả
//   node docker/waf/tests/show-audit.mjs --uri "OR 1=1"      yêu cầu MỚI NHẤT có URI chứa đoạn này (ví dụ yêu cầu gửi từ trình duyệt)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flags, rawDir, auditFor, auditByUri } from './lib.mjs';

let id = typeof flags.id === 'string' ? flags.id : null;
if (!id && flags.last) {
  try { id = JSON.parse(readFileSync(resolve(rawDir, 'last-test-id.json'), 'utf8')).testId; } catch { /* xử lý bên dưới */ }
}
const byUri = typeof flags.uri === 'string' ? flags.uri : null;
if (!id && !byUri) {
  console.error('Cần --last (sau khi chạy detection.mjs --only …), --id <X-Test-Id> hoặc --uri "<đoạn URI>".');
  process.exit(2);
}
const a = id ? await auditFor(id, 8) : auditByUri(byUri);
if (!a) {
  console.log(`Không có bản ghi audit cho ${id ? `X-Test-Id=${id}` : `URI chứa "${byUri}"`}.\nCó thể: yêu cầu không kích hoạt luật nào và trả 2xx (ModSecurity chỉ ghi giao dịch đáng chú ý), hoặc chưa bật WAF.`);
  process.exit(1);
}
const SEV = { 2: 'CRITICAL', 3: 'ERROR', 4: 'WARNING', 5: 'NOTICE' };
let uri = a.uri;
try { uri = decodeURIComponent(a.uri.replace(/\+/g, ' ')); } catch { /* giữ nguyên */ }
console.log(`Thời gian (UTC) : ${a.time}`);
console.log(`IP client       : ${a.clientIp}`);
console.log(`Yêu cầu         : ${a.method} ${uri}`);
if (a.userAgent && byUri) console.log(`User-Agent      : ${a.userAgent}`);
console.log(`Hành động       : ${a.action.toUpperCase()}  (HTTP ${a.httpCode}, is_interrupted=${a.interrupted})`);
console.log(`Anomaly score   : ${a.anomalyScore}  (ngưỡng chặn: 5)`);
console.log(`Luật khớp (${a.rules.length}):`);
for (const r of a.rules) console.log(`  ${r.id}  [${SEV[r.severity] ?? r.severity}]  ${r.message}  (${r.file})`);
if (id) console.log(`X-Test-Id       : ${id}`);
