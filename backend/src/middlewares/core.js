import crypto from 'node:crypto';
import { ZodError } from 'zod';
import { config } from '../config/index.js';
import { AppError, badRequest, forbidden, unauthorized } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { verifyToken } from '../services/tokenService.js';
import { getUserById } from '../services/userService.js';
import { audit } from '../services/auditService.js';

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/** Gán request_id và ghi 1 dòng log JSON cho mỗi request khi hoàn tất. */
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-ID', req.id);
  res.on('finish', () => {
    const status = res.statusCode;
    logger[status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info'](
      {
        event: 'http_request',
        request_id: req.id,
        user_id: req.user?.id ?? null,
        ip: req.ip,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status,
        duration_ms: Number(process.hrtime.bigint() - start) / 1e6,
      },
      'request',
    );
  });
  next();
}

/** Xác thực JWT, rồi nạp lại người dùng từ DB để tài khoản bị khóa/vô hiệu có hiệu lực ngay. */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized();
  const payload = verifyToken(token);
  const user = await getUserById(Number(payload.sub));
  if (!user || !user.isActive || user.isLocked) throw unauthorized('Phiên đăng nhập không hợp lệ.');
  req.user = user;
  next();
});

/** Chỉ cho phép các vai trò được liệt kê. */
export const authorize =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.role) ? next() : next(forbidden());

/** Validate params/query/body bằng zod; gán lại giá trị đã parse (loại bỏ trường lạ). */
export const validate = (schemas) => (req, _res, next) => {
  try {
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const parsed = schemas[part].parse(req[part] ?? {});
      if (part === 'query') Object.defineProperty(req, 'query', { value: parsed, writable: true });
      else req[part] = parsed;
    }
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(badRequest('Dữ liệu không hợp lệ.', 'VALIDATION_ERROR', details));
    }
    next(err);
  }
};

export function notFoundHandler(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Không tìm thấy đường dẫn.'));
}

export function errorHandler(err, req, res, _next) {
  let e = err;
  if (err.type === 'entity.parse.failed') e = badRequest('JSON không hợp lệ.');
  else if (err.type === 'entity.too.large')
    e = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu gửi lên quá lớn.');
  else if (err.code === 'LIMIT_FILE_SIZE')
    e = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Tệp vượt quá dung lượng cho phép.');
  else if (err.name === 'MulterError') e = badRequest('Tệp tải lên không hợp lệ.');

  const known = e instanceof AppError;
  const status = known ? e.status : 500;
  if (!known)
    logger.error(
      { request_id: req.id, err: { message: err.message, stack: err.stack } },
      'Lỗi không xử lý',
    );
  if (status === 403 && req.user) {
    audit(req, 'forbidden_access', {
      entityType: 'route',
      entityId: req.originalUrl.split('?')[0],
      metadata: { method: req.method },
    });
  }

  const body = {
    code: known ? e.code : 'INTERNAL_ERROR',
    message: known ? e.message : 'Đã xảy ra lỗi hệ thống.',
    details: known ? e.details : [],
  };
  // VERBOSE_ERRORS=true (baseline) lộ chi tiết nội bộ; hardened thì không
  if (config.verboseErrors && !known) body.details = [{ message: err.message, stack: err.stack }];
  res.status(status).json({ error: body });
}
