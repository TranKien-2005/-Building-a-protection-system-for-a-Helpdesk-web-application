import rateLimit from 'express-rate-limit';
import { config } from '../config/index.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const make = (max) =>
  rateLimit({
    windowMs: 60_000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => !config.rateLimit.enabled, // RATE_LIMIT_ENABLED=false → bỏ qua
    handler: (req, _res, next) => {
      logger.warn(
        { event: 'rate_limited', ip: req.ip, path: req.originalUrl.split('?')[0] },
        'Vượt giới hạn tần suất',
      );
      next(new AppError(429, 'RATE_LIMITED', 'Bạn gửi yêu cầu quá nhanh, vui lòng thử lại sau.'));
    },
  });

export const globalLimiter = make(config.rateLimit.max);
export const authLimiter = make(config.rateLimit.authMax);
