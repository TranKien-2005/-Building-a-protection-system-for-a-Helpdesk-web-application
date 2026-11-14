import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import { config } from '../config/index.js';

// Ghi JSON ra stdout và (nếu cấu hình) ra file để các bước Detect/Respond đọc
const streams = [{ stream: process.stdout }];
let fileWarning = null;

if (config.log.file && config.log.file !== '-') {
  try {
    fs.mkdirSync(path.dirname(config.log.file), { recursive: true });
    streams.push({ stream: pino.destination({ dest: config.log.file, sync: true }) });
  } catch (err) {
    fileWarning = `Không ghi được file log ${config.log.file}: ${err.message}`;
  }
}

export const logger = pino(
  {
    level: config.log.level,
    timestamp: pino.stdTimeFunctions.isoTime,
    base: { service: 'itdesk-api' },
    // Không bao giờ ghi thông tin xác thực vào log
    redact: ['req.headers.authorization', 'password', 'currentPassword', 'newPassword', 'token'],
  },
  pino.multistream(streams),
);

if (fileWarning) logger.warn(fileWarning);
