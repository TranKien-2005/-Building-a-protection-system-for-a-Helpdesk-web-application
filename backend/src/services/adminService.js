import { query } from '../db/pool.js';
import { conflict } from '../utils/errors.js';
import { meta } from '../utils/validation.js';
import { audit } from './auditService.js';

const uniqueViolation = (err, message) => {
  if (err.code === '23505') throw conflict(message);
  throw err;
};

export async function listDepartments() {
  const { rows } = await query(
    `SELECT d.id, d.name, count(u.id)::int AS user_count
     FROM departments d LEFT JOIN users u ON u.department_id = d.id GROUP BY d.id ORDER BY d.id`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, userCount: r.user_count }));
}

export async function createDepartment(req, name) {
  try {
    const { rows } = await query('INSERT INTO departments (name) VALUES ($1) RETURNING id, name', [
      name,
    ]);
    await audit(req, 'department_created', { entityType: 'department', entityId: rows[0].id });
    return { ...rows[0], userCount: 0 };
  } catch (err) {
    return uniqueViolation(err, 'Tên phòng ban đã tồn tại.');
  }
}

export async function listAllCategories() {
  const { rows } = await query(
    `SELECT c.id, c.name, c.is_active, count(t.id)::int AS ticket_count
     FROM categories c LEFT JOIN tickets t ON t.category_id = c.id GROUP BY c.id ORDER BY c.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    isActive: r.is_active,
    ticketCount: r.ticket_count,
  }));
}

export async function listActiveCategories() {
  const { rows } = await query('SELECT id, name FROM categories WHERE is_active ORDER BY name');
  return rows;
}

export async function createCategory(req, name) {
  try {
    const { rows } = await query(
      'INSERT INTO categories (name) VALUES ($1) RETURNING id, name, is_active',
      [name],
    );
    await audit(req, 'category_created', { entityType: 'category', entityId: rows[0].id });
    return { id: rows[0].id, name: rows[0].name, isActive: rows[0].is_active, ticketCount: 0 };
  } catch (err) {
    return uniqueViolation(err, 'Tên danh mục đã tồn tại.');
  }
}

export async function listAuditLogs(f) {
  const p = [];
  const where = [];
  const add = (sql, v) => {
    p.push(v);
    where.push(sql.replace('?', `$${p.length}`));
  };
  if (f.actorId) add('l.actor_id = ?', f.actorId);
  if (f.action) add('l.action = ?', f.action);
  if (f.from) add('l.created_at >= ?', f.from);
  if (f.to) add('l.created_at <= ?', f.to);
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = await query(`SELECT count(*)::int AS n FROM audit_logs l ${clause}`, p);
  const rows = await query(
    `SELECT l.*, u.full_name AS actor_name FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
     ${clause} ORDER BY l.created_at DESC, l.id DESC LIMIT $${p.length + 1} OFFSET $${p.length + 2}`,
    [...p, f.pageSize, (f.page - 1) * f.pageSize],
  );
  return {
    data: rows.rows.map((r) => ({
      id: Number(r.id),
      actor: r.actor_id ? { id: r.actor_id, fullName: r.actor_name } : null,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      metadata: r.metadata,
      ip: r.ip,
      userAgent: r.user_agent,
      createdAt: r.created_at,
    })),
    meta: meta(f.page, f.pageSize, total.rows[0].n),
  };
}
