import { createApp } from './app.js';
import { config } from './config/index.js';
import { pool } from './db/pool.js';
import { logger } from './utils/logger.js';

const server = createApp().listen(config.port, () => {
  logger.info(
    {
      event: 'startup',
      port: config.port,
      env: config.env,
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
