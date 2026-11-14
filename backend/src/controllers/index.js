import { query } from '../db/pool.js';
import * as admin from '../services/adminService.js';
import * as attachments from '../services/attachmentService.js';
import * as auth from '../services/authService.js';
import { audit } from '../services/auditService.js';
import * as comments from '../services/commentService.js';
import * as dashboard from '../services/dashboardService.js';
import * as tickets from '../services/ticketService.js';
import * as users from '../services/userService.js';
import { asyncHandler } from '../middlewares/core.js';

const ok = (res, data, status = 200) => res.status(status).json({ data });
const message = (text) => ({ message: text });

export const health = asyncHandler(async (_req, res) => {
  let db = 'up';
  try {
    await query('SELECT 1');
  } catch {
    db = 'down';
  }
  res
    .status(db === 'up' ? 200 : 503)
    .json({ data: { status: db === 'up' ? 'ok' : 'degraded', db, uptime: process.uptime() } });
});

// ---- Auth ----
export const login = asyncHandler(async (req, res) => ok(res, await auth.login(req, req.body)));
export const me = asyncHandler(async (req, res) => ok(res, req.user));
export const changePassword = asyncHandler(async (req, res) => {
  await auth.changePassword(req, req.body);
  ok(res, message('Đổi mật khẩu thành công.'));
});
export const forgotPassword = asyncHandler(async (req, res) => {
  await auth.forgotPassword(req, req.body.email);
  // Luôn trả cùng một thông báo để không lộ email nào tồn tại
  ok(res, message('Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi.'));
});
export const resetPassword = asyncHandler(async (req, res) => {
  await auth.resetPassword(req, req.body);
  ok(res, message('Đặt lại mật khẩu thành công. Vui lòng đăng nhập.'));
});

// ---- Tra cứu ----
export const listCategories = asyncHandler(async (_req, res) =>
  ok(res, await admin.listActiveCategories()),
);
export const listAgents = asyncHandler(async (req, res) =>
  ok(res, await users.listAgents(req.query.departmentId)),
);

// ---- Tickets ----
export const listTickets = asyncHandler(async (req, res) =>
  res.json(await tickets.listTickets(req.user, req.query)),
);
export const createTicket = asyncHandler(async (req, res) => {
  const t = await tickets.createTicket(req, req.body);
  res.location(`/api/tickets/${t.id}`);
  ok(res, t, 201);
});
export const getTicket = asyncHandler(async (req, res) => {
  const row = await tickets.getTicket(req.user, req.params.id);
  if (row.is_confidential) {
    await audit(req, 'confidential_ticket_viewed', {
      entityType: 'ticket',
      entityId: row.id,
      metadata: { via: 'detail' },
    });
  }
  const files = await attachments.listForTicket(row.id);
  ok(res, { ...tickets.toTicket(row, true), attachments: files });
});
export const updateTicket = asyncHandler(async (req, res) =>
  ok(res, await tickets.updateTicket(req, req.params.id, req.body)),
);

// ---- Comments / Attachments ----
export const listComments = asyncHandler(async (req, res) =>
  res.json(await comments.listComments(req, req.params.id, req.query)),
);
export const createComment = asyncHandler(async (req, res) =>
  ok(res, await comments.createComment(req, req.params.id, req.body), 201),
);
export const precheckAttachment = asyncHandler(async (req, _res, next) => {
  await attachments.assertCanAttach(req, req.params.id);
  next();
});
export const uploadAttachment = asyncHandler(async (req, res) =>
  ok(res, await attachments.saveAttachment(req, req.params.id), 201),
);
export const downloadAttachment = asyncHandler(async (req, res) => {
  const f = await attachments.getDownload(req, req.params.id);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.type(f.mime);
  res.download(f.path, f.name);
});

// ---- Dashboard ----
export const dashboardSummary = asyncHandler(async (req, res) =>
  ok(res, await dashboard.summary(req.user)),
);

// ---- Admin ----
export const adminListUsers = asyncHandler(async (req, res) =>
  res.json(await users.listUsers(req.query)),
);
export const adminCreateUser = asyncHandler(async (req, res) =>
  ok(res, await users.createUser(req, req.body), 201),
);
export const adminUpdateUser = asyncHandler(async (req, res) =>
  ok(res, await users.updateUser(req, req.params.id, req.body)),
);
export const adminUnlockUser = asyncHandler(async (req, res) =>
  ok(res, await users.unlockUser(req, req.params.id)),
);
export const adminListDepartments = asyncHandler(async (_req, res) =>
  ok(res, await admin.listDepartments()),
);
export const adminCreateDepartment = asyncHandler(async (req, res) =>
  ok(res, await admin.createDepartment(req, req.body.name), 201),
);
export const adminListCategories = asyncHandler(async (_req, res) =>
  ok(res, await admin.listAllCategories()),
);
export const adminCreateCategory = asyncHandler(async (req, res) =>
  ok(res, await admin.createCategory(req, req.body.name), 201),
);
export const adminAuditLogs = asyncHandler(async (req, res) =>
  res.json(await admin.listAuditLogs(req.query)),
);
