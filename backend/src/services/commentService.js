import { query } from '../db/pool.js';
import { conflict, forbidden } from '../utils/errors.js';
import { meta } from '../utils/validation.js';
import { audit } from './auditService.js';
import { getTicket } from './ticketService.js';

const toComment = (r) => ({
  id: r.id,
  ticketId: r.ticket_id,
  body: r.body,
  isInternal: r.is_internal,
  author: { id: r.author_id, fullName: r.author_name, role: r.author_role },
  createdAt: r.created_at,
});

const SELECT = `
  SELECT m.*, u.full_name AS author_name, u.role AS author_role
  FROM comments m JOIN users u ON u.id = m.author_id`;

export async function listComments(req, ticketId, { page, pageSize }) {
  const t = await getTicket(req.user, ticketId); // 404 nếu ngoài phạm vi
  if (t.is_confidential) {
    await audit(req, 'confidential_ticket_viewed', {
      entityType: 'ticket',
      entityId: ticketId,
      metadata: { via: 'comments' },
    });
  }
  // Nhân viên không bao giờ thấy bình luận nội bộ
  const staff = req.user.role !== 'employee';
  const filter = staff ? '' : 'AND NOT m.is_internal';
  const total = await query(
    `SELECT count(*)::int AS n FROM comments m WHERE m.ticket_id = $1 ${filter}`,
    [ticketId],
  );
  const rows = await query(
    `${SELECT} WHERE m.ticket_id = $1 ${filter} ORDER BY m.created_at, m.id LIMIT $2 OFFSET $3`,
    [ticketId, pageSize, (page - 1) * pageSize],
  );
  return { data: rows.rows.map(toComment), meta: meta(page, pageSize, total.rows[0].n) };
}

export async function createComment(req, ticketId, { body, isInternal }) {
  const t = await getTicket(req.user, ticketId);
  if (isInternal && req.user.role === 'employee')
    throw forbidden('Chỉ kỹ thuật viên hoặc admin được tạo bình luận nội bộ.');
  if (t.status === 'closed') throw conflict('Ticket đã đóng, không thể bình luận.');
  const { rows } = await query(
    'INSERT INTO comments (ticket_id, author_id, body, is_internal) VALUES ($1, $2, $3, $4) RETURNING id',
    [ticketId, req.user.id, body, isInternal],
  );
  await audit(req, 'comment_created', {
    entityType: 'ticket',
    entityId: ticketId,
    metadata: { commentId: rows[0].id, internal: isInternal },
  });
  const created = await query(`${SELECT} WHERE m.id = $1`, [rows[0].id]);
  return toComment(created.rows[0]);
}
