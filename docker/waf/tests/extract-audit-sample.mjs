#!/usr/bin/env node
// Trích bản audit log JSON rút gọn (sự kiện tiêu biểu) từ log THẬT của ModSecurity, đối chiếu theo X-Test-Id
// của lần chạy detection.mjs. Dùng làm mẫu cho GĐ4 (Detect) và GĐ5 (Fail2ban).
//   node docker/waf/tests/extract-audit-sample.mjs [docs/protect/raw/waf-on-hardened-detection.json]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { save, WAF_CONTAINER, AUDIT_FILE } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] ?? resolve(here, '../../../docs/protect/raw/waf-on-hardened-detection.json');
const det = JSON.parse(readFileSync(src, 'utf8'));
const PICK = ['A-SQLI2', 'A-XSS3', 'A-LFI2', 'A-RCE2', 'A-LOG4', 'A-SCAN1', 'A-FILE1', 'A-UPL1'];
const want = new Map(det.results.filter((r) => PICK.includes(r.id)).map((r) => [r.testId, r.id]));

const raw = execFileSync('docker', ['exec', WAF_CONTAINER, 'cat', AUDIT_FILE], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const SCORING = /^(949|959|980)/;
const events = [];
for (const line of raw.split('\n')) {
  const m = line.match(/"x-test-id":"([0-9a-f-]{36})"/i);
  if (!m || !want.has(m[1])) continue;
  const tx = JSON.parse(line).transaction;
  const msgs = tx.messages ?? [];
  const total = msgs.find((x) => x.details?.ruleId === '949110')?.message.match(/Total Score:\s*(\d+)/)?.[1];
  events.push({
    case: want.get(m[1]),
    time_stamp: tx.time_stamp,
    unique_id: tx.unique_id,
    client_ip: tx.client_ip,
    method: tx.request.method,
    uri: tx.request.uri,
    user_agent: tx.request.headers['User-Agent'] ?? tx.request.headers['user-agent'],
    http_code: tx.response.http_code,
    is_interrupted: tx.is_interrupted,
    action: tx.is_interrupted ? 'deny' : 'pass',
    anomaly_score: total !== undefined ? Number(total) : null,
    rules: msgs.filter((x) => x.details?.ruleId && !SCORING.test(x.details.ruleId)).map((x) => ({
      id: x.details.ruleId, message: x.message, severity: x.details.severity, file: x.details.file.split('/').pop(), line: x.details.lineNumber,
    })),
    decision_rule: msgs.find((x) => x.details?.ruleId === '949110')?.message ?? null,
  });
}
save('waf-audit-sample', {
  note: 'Bản rút gọn từ /var/log/modsecurity/audit/audit.json (WAF On, paranoia 1, hardened). Đã bỏ body/headers/response; giữ các trường Detect/Fail2ban cần.',
  source: 'docs/protect/raw/waf-on-hardened-detection.json (đối chiếu theo header X-Test-Id)',
  events,
});
console.log(events.length, 'sự kiện');
