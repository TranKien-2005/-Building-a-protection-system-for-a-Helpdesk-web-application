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

async function registerFailure(req, u) {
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
    metadata: { reason: 'bad_password', attempts: count },
  });
  if (lock) {
    await audit(req, 'account_locked', {
      actorId: u.id,
      entityType: 'user',
      entityId: u.id,
      metadata: { minutes: config.login.lockMinutes, level: 'warning' },
    });
  }
}

export async function changePassword(req, { currentPassword, newPassword }) {
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
    throw unauthorized('Mật khẩu hiện tại không đúng.');
  }
  if (currentPassword === newPassword) throw badRequest('Mật khẩu mới phải khác mật khẩu cũ.');
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [
    await hashPassword(newPassword),
    req.user.id,
  ]);
  await audit(req, 'password_changed', { entityType: 'user', entityId: req.user.id });
}

export async function forgotPassword(req, email) {
  const { rows } = await query('SELECT id, email FROM users WHERE email = $1 AND is_active', [
    email.toLowerCase(),
  ]);
  if (rows[0]) {
    const token = crypto.randomBytes(32).toString('hex');
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [rows[0].id, sha256(token), config.resetTokenMinutes],
    );
    // Email giả: chỉ ghi log, không gửi thật
    logger.info(
      {
        event: 'mail_mock',
        to: rows[0].email,
        reset_link: `${config.frontendUrl}/reset-password?token=${token}`,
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
      'UPDATE users SET password_hash = $1, failed_login_count = 0, locked_until = NULL WHERE id = $2',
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
}
