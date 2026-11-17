import bcrypt from 'bcrypt';
import { config } from '../config/index.js';
import { query } from '../db/pool.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { meta } from '../utils/validation.js';
import { audit } from './auditService.js';

const USER_SELECT = `
  SELECT u.id, u.email, u.full_name, u.role, u.is_active, u.locked_until, u.failed_login_count,
         u.last_login_at, u.created_at, u.token_version, u.department_id, d.name AS department_name,
         (u.locked_until IS NOT NULL AND u.locked_until > now()) AS is_locked
  FROM users u LEFT JOIN departments d ON d.id = u.department_id`;

export const toUser = (r) => ({
  id: r.id,
  email: r.email,
  fullName: r.full_name,
  role: r.role,
  isActive: r.is_active,
  isLocked: r.is_locked,
  department: r.department_id ? { id: r.department_id, name: r.department_name } : null,
  createdAt: r.created_at,
});

const toAdminUser = (r) => ({
  ...toUser(r),
  lockedUntil: r.is_locked ? r.locked_until : null,
  failedLoginCount: r.failed_login_count,
  lastLoginAt: r.last_login_at,
});

export async function getUserById(id) {
  const { rows } = await query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  if (!rows[0]) return null;
  const user = toUser(rows[0]);
  // Không đưa vào JSON trả về client; chỉ dùng để so khớp claim tv của JWT
  Object.defineProperty(user, 'tokenVersion', { value: rows[0].token_version, enumerable: false });
  return user;
}

export const hashPassword = (plain) => bcrypt.hash(plain, config.bcryptRounds);

async function assertDepartment(id) {
  if (id == null) return;
  const { rowCount } = await query('SELECT 1 FROM departments WHERE id = $1', [id]);
  if (!rowCount) throw badRequest('Phòng ban không tồn tại.', 'INVALID_DEPARTMENT');
}

export async function listUsers(f) {
  const where = [];
  const p = [];
  const add = (sql, v) => {
    p.push(v);
    where.push(sql.replace(/\?/g, `$${p.length}`));
  };
  if (f.q) add('(u.email ILIKE ? OR u.full_name ILIKE ?)', `%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
  if (f.role) add('u.role = ?', f.role);
  if (f.isActive !== undefined) add('u.is_active = ?', f.isActive);
  if (f.departmentId) add('u.department_id = ?', f.departmentId);
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = await query(`SELECT count(*)::int AS n FROM users u ${clause}`, p);
  const rows = await query(
    `${USER_SELECT} ${clause} ORDER BY u.id LIMIT $${p.length + 1} OFFSET $${p.length + 2}`,
    [...p, f.pageSize, (f.page - 1) * f.pageSize],
  );
  return { data: rows.rows.map(toAdminUser), meta: meta(f.page, f.pageSize, total.rows[0].n) };
}

export async function createUser(req, body) {
  await assertDepartment(body.departmentId);
  const hash = await hashPassword(body.password);
  let id;
  try {
    const r = await query(
      `INSERT INTO users (email, full_name, password_hash, role, department_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [body.email.toLowerCase(), body.fullName, hash, body.role, body.departmentId ?? null],
    );
    id = r.rows[0].id;
  } catch (err) {
    if (err.code === '23505') throw conflict('Email đã tồn tại.');
    throw err;
  }
  await audit(req, 'user_created', {
    entityType: 'user',
    entityId: id,
    metadata: { role: body.role },
  });
  return getUserById(id);
}

export async function updateUser(req, id, body) {
  const { rows } = await query('SELECT id, role, is_active FROM users WHERE id = $1', [id]);
  const cur = rows[0];
  if (!cur) throw notFound('Không tìm thấy người dùng.');
  if (body.departmentId !== undefined) await assertDepartment(body.departmentId);

  const demoting = (body.role && body.role !== 'admin') || body.isActive === false;
  if (id === req.user.id && demoting) {
    throw conflict('Không thể tự hạ vai trò hoặc tự vô hiệu hóa chính mình.');
  }
  if (cur.role === 'admin' && cur.is_active && demoting) {
    const { rows: n } = await query(
      "SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND is_active AND id <> $1",
      [id],
    );
    if (n[0].n === 0) throw conflict('Hệ thống phải còn ít nhất một admin hoạt động.');
  }

  const sets = [];
  const p = [];
  const set = (col, v) => {
    p.push(v);
    sets.push(`${col} = $${p.length}`);
  };
  if (body.role !== undefined) set('role', body.role);
  if (body.isActive !== undefined) set('is_active', body.isActive);
  if (body.departmentId !== undefined) set('department_id', body.departmentId);
  p.push(id);
  await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${p.length}`, p);

  if (body.role !== undefined && body.role !== cur.role) {
    await audit(req, 'role_changed', {
      entityType: 'user',
      entityId: id,
      metadata: { from: cur.role, to: body.role, level: 'warning' },
    });
  }
  if (body.isActive !== undefined && body.isActive !== cur.is_active) {
    await audit(req, body.isActive ? 'user_activated' : 'user_deactivated', {
      entityType: 'user',
      entityId: id,
      metadata: { level: 'warning' },
    });
  }
  if (body.departmentId !== undefined) {
    await audit(req, 'user_department_changed', {
      entityType: 'user',
      entityId: id,
      metadata: { departmentId: body.departmentId },
    });
  }
  return getUserById(id);
}

export async function unlockUser(req, id) {
  const { rows } = await query(
    'SELECT (locked_until IS NOT NULL AND locked_until > now()) AS locked, failed_login_count FROM users WHERE id = $1',
    [id],
  );
  if (!rows[0]) throw notFound('Không tìm thấy người dùng.');
  if (!rows[0].locked && rows[0].failed_login_count === 0)
    throw conflict('Tài khoản không đang bị khóa.');
  await query('UPDATE users SET locked_until = NULL, failed_login_count = 0 WHERE id = $1', [id]);
  await audit(req, 'user_unlocked', { entityType: 'user', entityId: id });
  return getUserById(id);
}

export async function listAgents(departmentId) {
  const p = [];
  let extra = '';
  if (departmentId) {
    p.push(departmentId);
    extra = ' AND u.department_id = $1';
  }
  const { rows } = await query(
    `${USER_SELECT} WHERE u.role = 'agent' AND u.is_active ${extra} ORDER BY u.full_name`,
    p,
  );
  return rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    department: r.department_id ? { id: r.department_id, name: r.department_name } : null,
  }));
}
