import { createApp } from './app.js';
import { config } from './config/index.js';
import { pool } from './db/pool.js';
import { logger } from './utils/logger.js';

// Vai trò DB của ứng dụng: ở production không được là superuser (PR.AC-4). Lỗi truy vấn lúc khởi động
// (DB chưa sẵn sàng) không chặn server; /api/health sẽ báo trạng thái.
let dbRole = null;
let dbSuperuser = null;
try {
  const r = await pool.query(
    'SELECT current_user AS u, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS su',
  );
  dbRole = r.rows[0].u;
  dbSuperuser = r.rows[0].su;
} catch (err) {
  logger.warn({ err: err.message }, 'Chưa kiểm tra được vai trò DB lúc khởi động');
}
if (config.env === 'production' && dbSuperuser) {
  logger.error({ db_role: dbRole }, 'Từ chối khởi động: ứng dụng đang kết nối DB bằng superuser');
  console.error(`Từ chối khởi động ở production: vai trò DB "${dbRole}" là superuser. Đặt APP_DB_PASSWORD để dùng vai trò quyền tối thiểu.`);
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  logger.info(
    {
      event: 'startup',
      port: config.port,
      env: config.env,
      db_role: dbRole,
      db_superuser: dbSuperuser,
      rate_limit: config.rateLimit.enabled,
      verbose_errors: config.verboseErrors,
      swagger: config.enableSwagger,
      security_headers: config.securityHeaders,
    },
    `ITDesk API lắng nghe tại cổng ${config.port}`,
  );
});

function shutdown(signal) {
  logger.info({ signal }, 'Đang tắt máy chủ');
  server.close(() => pool.end().finally(() => process.exit(0)));
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
