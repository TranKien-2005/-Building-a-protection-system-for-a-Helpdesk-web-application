import path from 'node:path';
import dotenv from 'dotenv';

// Chọn file cấu hình: ENV_FILE=.env.hardened npm start (mặc định .env)
dotenv.config({ path: process.env.ENV_FILE || '.env' });

const env = process.env;
const str = (k, d) => (env[k] !== undefined && env[k] !== '' ? env[k] : d);
const int = (k, d) => {
  const v = Number.parseInt(env[k] ?? '', 10);
  return Number.isNaN(v) ? d : v;
};
const bool = (k, d) =>
  env[k] === undefined || env[k] === '' ? d : ['1', 'true', 'yes'].includes(env[k].toLowerCase());
const list = (k, d) =>
  str(k, d)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

function required(k) {
  if (!env[k]) throw new Error(`Thiếu biến môi trường bắt buộc: ${k}`);
  return env[k];
}

// TRUST_PROXY: số hop, true/false, hoặc danh sách CIDR
function parseTrustProxy(v) {
  if (v === undefined || v === '' || v === 'false') return false;
  if (v === 'true') return true;
  return /^\d+$/.test(v) ? Number(v) : v;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET phải dài tối thiểu 32 ký tự.');

export const config = {
  env: str('NODE_ENV', 'development'),
  port: int('PORT', 4000),
  databaseUrl: required('DATABASE_URL'),
  jwt: { secret: jwtSecret, expiresIn: str('JWT_EXPIRES_IN', '30m') },
  corsOrigins: list('CORS_ORIGINS', 'http://localhost:5173'),
  trustProxy: parseTrustProxy(env.TRUST_PROXY),
  rateLimit: {
    enabled: bool('RATE_LIMIT_ENABLED', true),
    max: int('RATE_LIMIT_MAX', 120), // yêu cầu / phút / IP
    authMax: int('AUTH_RATE_LIMIT_MAX', 10), // riêng cho /auth/*
  },
  login: {
    maxAttempts: int('LOGIN_MAX_ATTEMPTS', 5),
    lockMinutes: int('LOGIN_LOCK_MINUTES', 15),
  },
  password: {
    minLength: int('PASSWORD_MIN_LENGTH', 10),
    requireComplexity: bool('PASSWORD_REQUIRE_COMPLEXITY', true),
  },
  bcryptRounds: int('BCRYPT_ROUNDS', 12),
  resetTokenMinutes: int('RESET_TOKEN_MINUTES', 30),
  frontendUrl: str('FRONTEND_URL', 'http://localhost:5173'),
  verboseErrors: bool('VERBOSE_ERRORS', false),
  enableSwagger: bool('ENABLE_SWAGGER', false),
  securityHeaders: str('SECURITY_HEADERS', 'full'), // full | minimal
  upload: {
    dir: path.resolve(str('UPLOAD_DIR', './uploads')),
    maxBytes: int('MAX_UPLOAD_MB', 5) * 1024 * 1024,
    allowedTypes: list('ALLOWED_UPLOAD_TYPES', 'image/png,image/jpeg,application/pdf,text/plain'),
    maxPerTicket: int('MAX_ATTACHMENTS_PER_TICKET', 5),
  },
  // LOG_FILE=- để tắt ghi file
  log: { level: str('LOG_LEVEL', 'info'), file: str('LOG_FILE', '/var/log/itdesk/app.log') },
  seedPassword: env.SEED_PASSWORD,
};
