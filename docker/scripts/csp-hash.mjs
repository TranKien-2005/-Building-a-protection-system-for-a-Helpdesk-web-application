#!/usr/bin/env node
// In hash CSP (sha256) của các script nội tuyến trong frontend/index.html, để dán vào docker/nginx/security-headers.conf.
// Chạy lại mỗi khi sửa script nội tuyến (hiện có 1: áp dụng giao diện sáng/tối trước khi vẽ).
//   node docker/scripts/csp-hash.mjs
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../frontend/index.html', import.meta.url), 'utf8');
const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
  (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
);
console.log(hashes.length ? hashes.join(' ') : '(không có script nội tuyến)');
