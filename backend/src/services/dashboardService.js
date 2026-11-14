import { query } from '../db/pool.js';
import { PRIORITIES, STATUSES } from '../utils/validation.js';
import { scopeSql } from './ticketService.js';

const zeroed = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));

/** Số liệu tổng hợp, chỉ tính trên ticket nằm trong phạm vi của người gọi. */
export async function summary(user) {
  const p = [];
  const scope = scopeSql(user, p);
  const from = `FROM tickets t WHERE ${scope}`;

  const [status, priority, category, days, due, total] = await Promise.all([
    query(`SELECT t.status AS k, count(*)::int AS n ${from} GROUP BY t.status`, p),
    query(`SELECT t.priority AS k, count(*)::int AS n ${from} GROUP BY t.priority`, p),
    query(
      `SELECT c.id, c.name, count(*)::int AS n
       FROM tickets t JOIN categories c ON c.id = t.category_id WHERE ${scope}
       GROUP BY c.id, c.name ORDER BY n DESC, c.name`,
      p,
    ),
    query(
      `SELECT to_char(g.d, 'YYYY-MM-DD') AS date, count(x.id)::int AS created
       FROM generate_series(current_date - 13, current_date, interval '1 day') AS g(d)
       LEFT JOIN (SELECT t.id, t.created_at ${from}) x ON x.created_at::date = g.d::date
       GROUP BY g.d ORDER BY g.d`,
      p,
    ),
    query(
      `SELECT t.id, t.code, t.title, t.priority, t.status, t.sla_due_at, t.assignee_id, a.full_name AS assignee_name
       FROM tickets t LEFT JOIN users a ON a.id = t.assignee_id
       WHERE ${scope} AND t.status NOT IN ('resolved', 'closed') AND t.sla_due_at < now() + interval '4 hours'
       ORDER BY t.sla_due_at LIMIT 10`,
      p,
    ),
    query(`SELECT count(*)::int AS n ${from}`, p),
  ]);

  const byStatus = zeroed(STATUSES);
  status.rows.forEach((r) => (byStatus[r.k] = r.n));
  const byPriority = zeroed(PRIORITIES);
  priority.rows.forEach((r) => (byPriority[r.k] = r.n));

  return {
    total: total.rows[0].n,
    byStatus,
    byPriority,
    byCategory: category.rows.map((r) => ({ categoryId: r.id, name: r.name, count: r.n })),
    last14Days: days.rows,
    dueSoon: due.rows.map((r) => ({
      id: r.id,
      code: r.code,
      title: r.title,
      priority: r.priority,
      status: r.status,
      dueAt: r.sla_due_at,
      assignee: r.assignee_id ? { id: r.assignee_id, fullName: r.assignee_name } : null,
    })),
  };
}
