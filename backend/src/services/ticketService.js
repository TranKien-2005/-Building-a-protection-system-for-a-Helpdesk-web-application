import { query } from '../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { SLA_HOURS, TRANSITIONS, meta } from '../utils/validation.js';
import { audit } from './auditService.js';

/**
 * Phạm vi ticket người dùng được xem (ma trận quyền, mục 2 của api-contract).
 * Thêm tham số cần thiết vào mảng p và trả về điều kiện WHERE.
 */
export function scopeSql(user, p) {
  if (user.role === 'admin') return 'TRUE';
  p.push(user.id);
  const uid = `$${p.length}`;
  if (user.role === 'employee') return `t.requester_id = ${uid}`;
  // agent: ticket của mình/được giao cho mình, hoặc ticket không mật thuộc phòng ban / chưa giao
  p.push(user.department?.id ?? null);
  const dep = `$${p.length}::int`;
  return `(t.requester_id = ${uid} OR t.assignee_id = ${uid}
           OR (NOT t.is_confidential AND (t.assignee_id IS NULL OR t.department_id = ${dep})))`;
}

// Bình luận nội bộ chỉ tính cho nhân viên hỗ trợ (giá trị cố định, không lấy từ input)
const selectSql = (user) => `
  SELECT t.*, c.name AS category_name, d.name AS department_name,
         r.full_name AS requester_name, a.full_name AS assignee_name,
         (SELECT count(*)::int FROM attachments x WHERE x.ticket_id = t.id) AS attachment_count,
         (SELECT count(*)::int FROM comments m WHERE m.ticket_id = t.id
            AND (${user.role !== 'employee'} OR NOT m.is_internal)) AS comment_count,
         (t.sla_due_at < now() AND t.status NOT IN ('resolved', 'closed')) AS is_overdue
  FROM tickets t
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN departments d ON d.id = t.department_id
  JOIN users r ON r.id = t.requester_id
  LEFT JOIN users a ON a.id = t.assignee_id`;

export const toTicket = (r, withDescription = false) => ({
  id: r.id,
  code: r.code,
  title: r.title,
  ...(withDescription && { description: r.description }),
  status: r.status,
  priority: r.priority,
  isConfidential: r.is_confidential,
  category: r.category_id ? { id: r.category_id, name: r.category_name } : null,
  department: r.department_id ? { id: r.department_id, name: r.department_name } : null,
  requester: { id: r.requester_id, fullName: r.requester_name },
  assignee: r.assignee_id ? { id: r.assignee_id, fullName: r.assignee_name } : null,
  dueAt: r.sla_due_at,
  isOverdue: r.is_overdue,
  attachmentCount: r.attachment_count,
  commentCount: r.comment_count,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  resolvedAt: r.resolved_at,
});

const SORT_COLUMNS = {
  createdAt: 't.created_at',
  updatedAt: 't.updated_at',
  priority: "array_position(ARRAY['low','medium','high','urgent']::text[], t.priority::text)",
};

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

export async function listTickets(user, f) {
  const p = [];
  const where = [scopeSql(user, p)];
  const add = (sql, v) => {
    p.push(v);
    where.push(sql.replace(/\?/g, `$${p.length}`));
  };
  if (f.status) add('t.status = ?', f.status);
  if (f.priority) add('t.priority = ?', f.priority);
  if (f.categoryId) add('t.category_id = ?', f.categoryId);
  if (f.assigneeId === 'none') where.push('t.assignee_id IS NULL');
  else if (f.assigneeId) add('t.assignee_id = ?', f.assigneeId);
  if (f.mine) add('t.requester_id = ?', user.id);
  if (f.q) add('(t.title ILIKE ? OR t.description ILIKE ?)', `%${escapeLike(f.q)}%`);

  const clause = where.join(' AND ');
  const dir = f.order === 'asc' ? 'ASC' : 'DESC'; // chỉ nhận giá trị trong danh sách trắng
  const orderBy = `${SORT_COLUMNS[f.sort]} ${dir}, t.id`;
  const count = await query(`SELECT count(*)::int AS n FROM tickets t WHERE ${clause}`, p);
  const rows = await query(
    `${selectSql(user)} WHERE ${clause} ORDER BY ${orderBy} LIMIT $${p.length + 1} OFFSET $${p.length + 2}`,
    [...p, f.pageSize, (f.page - 1) * f.pageSize],
  );
  return {
    data: rows.rows.map((r) => toTicket(r)),
    meta: meta(f.page, f.pageSize, count.rows[0].n),
  };
}

/** Trả ticket nếu người dùng có quyền xem, ngược lại 404 (không lộ sự tồn tại). */
export async function getTicket(user, id) {
  const p = [id];
  const { rows } = await query(`${selectSql(user)} WHERE t.id = $1 AND ${scopeSql(user, p)}`, p);
  if (!rows[0]) throw notFound('Không tìm thấy ticket.');
  return rows[0];
}

async function assertCategory(id) {
  const { rowCount } = await query('SELECT 1 FROM categories WHERE id = $1 AND is_active', [id]);
  if (!rowCount) throw badRequest('Danh mục không tồn tại hoặc đã tắt.', 'INVALID_CATEGORY');
}

export async function createTicket(req, body) {
  const u = req.user;
  await assertCategory(body.categoryId);
  const { rows } = await query(
    `INSERT INTO tickets (title, description, priority, category_id, requester_id, department_id, is_confidential, sla_due_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(hours => $8))
     RETURNING id`,
    [
      body.title,
      body.description,
      body.priority,
      body.categoryId,
      u.id,
      u.department?.id ?? null,
      body.isConfidential,
      SLA_HOURS[body.priority],
    ],
  );
  const id = rows[0].id;
  await audit(req, 'ticket_created', {
    entityType: 'ticket',
    entityId: id,
    metadata: { priority: body.priority, confidential: body.isConfidential },
  });
  return toTicket(await getTicket(u, id), true);
}

export async function updateTicket(req, id, body) {
  const u = req.user;
  const t = await getTicket(u, id);
  if (t.status === 'closed') throw conflict('Ticket đã đóng, không thể chỉnh sửa.');

  // --- Kiểm tra quyền theo từng trường ---
  const keys = Object.keys(body);
  if (u.role === 'employee') {
    const reopen = t.status === 'resolved' && body.status === 'in_progress';
    if (keys.some((k) => k !== 'status') || !(body.status === 'closed' || reopen)) {
      throw forbidden('Nhân viên chỉ được đóng ticket hoặc yêu cầu mở lại ticket của mình.');
    }
  } else if (u.role === 'agent' && body.assigneeId !== undefined) {
    const takes = body.assigneeId === u.id && t.assignee_id === null;
    const releases = body.assigneeId === null && t.assignee_id === u.id;
    if (!takes && !releases)
      throw forbidden('Kỹ thuật viên chỉ được nhận việc hoặc trả lại ticket của mình.');
  }

  // --- Kiểm tra giá trị hợp lệ ---
  if (
    body.status !== undefined &&
    body.status !== t.status &&
    !TRANSITIONS[t.status].includes(body.status)
  ) {
    throw conflict(`Không thể chuyển trạng thái từ ${t.status} sang ${body.status}.`);
  }
  if (body.categoryId) await assertCategory(body.categoryId);
  if (body.assigneeId) {
    const { rowCount } = await query(
      "SELECT 1 FROM users WHERE id = $1 AND is_active AND role IN ('agent', 'admin')",
      [body.assigneeId],
    );
    if (!rowCount) throw badRequest('Người xử lý không hợp lệ.', 'INVALID_ASSIGNEE');
  }

  const sets = ['updated_at = now()'];
  const p = [];
  const set = (sql, v) => {
    p.push(v);
    sets.push(sql.replace('?', `$${p.length}`));
  };
  const statusChanged = body.status !== undefined && body.status !== t.status;
  if (statusChanged) {
    set('status = ?', body.status);
    if (body.status === 'resolved') sets.push('resolved_at = now()');
    else if (t.status === 'resolved') sets.push('resolved_at = NULL');
  }
  const priorityChanged = body.priority !== undefined && body.priority !== t.priority;
  if (priorityChanged) {
    set('priority = ?', body.priority);
    set('sla_due_at = created_at + make_interval(hours => ?)', SLA_HOURS[body.priority]);
  }
  if (body.categoryId !== undefined) set('category_id = ?', body.categoryId);
  const assigneeChanged = body.assigneeId !== undefined && body.assigneeId !== t.assignee_id;
  if (assigneeChanged) set('assignee_id = ?', body.assigneeId);

  // Điều kiện status hiện tại chặn chuyển trạng thái chồng chéo giữa hai request
  p.push(id, t.status);
  const r = await query(
    `UPDATE tickets SET ${sets.join(', ')} WHERE id = $${p.length - 1} AND status = $${p.length}`,
    p,
  );
  if (!r.rowCount) throw conflict('Ticket vừa được thay đổi bởi người khác, vui lòng tải lại.');

  const ref = { entityType: 'ticket', entityId: id };
  if (statusChanged)
    await audit(req, 'ticket_status_changed', {
      ...ref,
      metadata: { from: t.status, to: body.status },
    });
  if (assigneeChanged)
    await audit(req, 'ticket_assigned', {
      ...ref,
      metadata: { from: t.assignee_id, to: body.assigneeId },
    });
  if (priorityChanged || body.categoryId !== undefined) {
    await audit(req, 'ticket_updated', {
      ...ref,
      metadata: { priority: body.priority, categoryId: body.categoryId },
    });
  }
  return toTicket(await getTicket(u, id), true);
}
