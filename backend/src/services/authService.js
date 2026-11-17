import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { config } from '../config/index.js';
import { query, withTransaction } from '../db/pool.js';
import { AppError, badRequest, unauthorized } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { audit } from './auditService.js';
import { signToken } from './tokenService.js';
import { getUserById, hashPassword } from './userService.js';

const BAD_CREDENTIALS = 'Email hoặc mật khẩu không đúng.';
// Hash giả để thời gian phản hồi không lộ email có tồn tại hay không
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 4);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function login(req, { email, password }) {
  const { rows } = await query(
    `SELECT id, password_hash, is_active, failed_login_count,
            (locked_until IS NOT NULL AND locked_until > now()) AS is_locked
     FROM users WHERE email = $1`,
    [email.toLowerCase()],
  );
  const u = rows[0];

  if (!u) {
    await bcrypt.compare(password, DUMMY_HASH);
    await audit(req, 'login_failed', {
      entityType: 'user',
      metadata: { email: email.toLowerCase(), reason: 'unknown_email' },
    });
    throw unauthorized(BAD_CREDENTIALS);
  }
  if (u.is_locked) {
    await audit(req, 'login_failed', {
      actorId: u.id,
      entityType: 'user',
      entityId: u.id,
      metadata: { reason: 'locked' },
    });
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      'Tài khoản đang bị khóa tạm thời do đăng nhập sai nhiều lần.',
    );
  }

  const ok = await bcrypt.compare(password, u.password_hash);
  if (!ok || !u.is_active) {
    if (!ok) await registerFailure(req, u);
    else
      await audit(req, 'login_failed', {
        actorId: u.id,
        entityType: 'user',
        entityId: u.id,
        metadata: { reason: 'inactive' },
      });
    throw unauthorized(BAD_CREDENTIALS);
  }

  await query(
    'UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = $1',
    [u.id],
  );
  const user = await getUserById(u.id);
  await audit(req, 'login_success', { actorId: u.id, entityType: 'user', entityId: u.id });
  return { ...signToken(user), user };
}

/** Tăng bộ đếm sai và khóa khi vượt ngưỡng; trả về true nếu tài khoản vừa bị khóa. */
async function registerFailure(req, u, reason = 'bad_password') {
  const count = u.failed_login_count + 1;
  const lock = count >= config.login.maxAttempts;
  await query(
    `UPDATE users SET failed_login_count = $2,
       locked_until = CASE WHEN $3 THEN now() + make_interval(mins => $4) ELSE locked_until END
     WHERE id = $1`,
    [u.id, count, lock, config.login.lockMinutes],
  );
  await audit(req, 'login_failed', {
    actorId: u.id,
    entityType: 'user',
    entityId: u.id,
    metadata: { reason, attempts: count },
  });
  if (lock) {
    await audit(req, 'account_locked', {
      actorId: u.id,
      entityType: 'user',
      entityId: u.id,
      metadata: { minutes: config.login.lockMinutes, level: 'warning' },
    });
  }
  return lock;
}

export async function changePassword(req, { currentPassword, newPassword }) {
  const { rows } = await query('SELECT password_hash, failed_login_count FROM users WHERE id = $1', [
    req.user.id,
  ]);
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
    // Cùng bộ đếm với đăng nhập: kẻ có token bị đánh cắp không thể dò mật khẩu hiện tại không giới hạn
    const locked = await registerFailure(
      req,
      { id: req.user.id, failed_login_count: rows[0].failed_login_count },
      'bad_current_password',
    );
    if (locked)
      throw new AppError(423, 'ACCOUNT_LOCKED', 'Tài khoản đang bị khóa tạm thời do nhập sai nhiều lần.');
    throw unauthorized('Mật khẩu hiện tại không đúng.');
  }
  if (currentPassword === newPassword) throw badRequest('Mật khẩu mới phải khác mật khẩu cũ.');
  await query('UPDATE users SET password_hash = $1, failed_login_count = 0, token_version = token_version + 1 WHERE id = $2', [
    await hashPassword(newPassword),
    req.user.id,
  ]);
  await audit(req, 'password_changed', { entityType: 'user', entityId: req.user.id });
  await audit(req, 'token_revoked', {
    entityType: 'user',
    entityId: req.user.id,
    metadata: { reason: 'password_changed' },
  });
}

export async function forgotPassword(req, email) {
  const { rows } = await query('SELECT id, email FROM users WHERE email = $1 AND is_active', [
    email.toLowerCase(),
  ]);
  if (rows[0]) {
    // Giới hạn theo email (ngoài giới hạn theo IP): chặn việc dùng quên mật khẩu để làm ngập hộp thư
    // một người. Trả cùng một thông báo, không lộ email có tồn tại hay không.
    const recent = await query(
      `SELECT count(*)::int AS n FROM audit_logs
       WHERE action = 'password_reset_requested' AND actor_id = $1 AND created_at > now() - interval '15 minutes'`,
      [rows[0].id],
    );
    if (recent.rows[0].n >= config.forgotPerEmailMax) {
      await audit(req, 'rate_limited', {
        actorId: rows[0].id,
        entityType: 'user',
        entityId: rows[0].id,
        metadata: { scope: 'forgot_password_email' },
      });
      return;
    }
    // Chỉ token mới nhất có hiệu lực: vô hiệu các token cũ chưa dùng
    await query(
      'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
      [rows[0].id],
    );
    const token = crypto.randomBytes(32).toString('hex');
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [rows[0].id, sha256(token), config.resetTokenMinutes],
    );
    // Email giả: không gửi thật. Token (bí mật) chỉ được ghi vào log khi MAIL_MOCK_LOG_LINK=true.
    logger.info(
      {
        event: 'mail_mock',
        to: rows[0].email,
        ...(config.mailMockLogLink && {
          reset_link: `${config.frontendUrl}/reset-password?token=${token}`,
        }),
      },
      '[MAIL-MOCK] đặt lại mật khẩu',
    );
    await audit(req, 'password_reset_requested', {
      actorId: rows[0].id,
      entityType: 'user',
      entityId: rows[0].id,
    });
  }
}

export async function resetPassword(req, { token, newPassword }) {
  const hash = await hashPassword(newPassword);
  const userId = await withTransaction(async (c) => {
    // Đánh dấu đã dùng ngay trong câu lệnh để token chỉ dùng được một lần
    const { rows } = await c.query(
      `UPDATE password_reset_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`,
      [sha256(token)],
    );
    if (!rows[0]) return null;
    await c.query(
      'UPDATE users SET password_hash = $1, failed_login_count = 0, locked_until = NULL, token_version = token_version + 1 WHERE id = $2',
      [hash, rows[0].user_id],
    );
    await c.query(
      'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
      [rows[0].user_id],
    );
    return rows[0].user_id;
  });
  if (!userId) throw badRequest('Liên kết không hợp lệ hoặc đã hết hạn.', 'INVALID_TOKEN');
  await audit(req, 'password_reset', { actorId: userId, entityType: 'user', entityId: userId });
  await audit(req, 'token_revoked', {
    actorId: userId,
    entityType: 'user',
    entityId: userId,
    metadata: { reason: 'password_reset' },
  });
}
