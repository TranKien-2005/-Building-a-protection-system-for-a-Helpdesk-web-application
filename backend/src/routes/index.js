import { Router } from 'express';
import { z } from 'zod';
import * as c from '../controllers/index.js';
import { authenticate, authorize, validate } from '../middlewares/core.js';
import { authLimiter } from '../middlewares/rateLimit.js';
import { upload } from '../services/attachmentService.js';
import {
  PRIORITIES,
  ROLES,
  STATUSES,
  idParam,
  pagingSchema,
  passwordSchema,
  uuidParam,
} from '../utils/validation.js';

const r = Router();
const staff = authorize('agent', 'admin');
const adminOnly = authorize('admin');
const idParams = { params: z.object({ id: idParam }) };
const ticketParams = { params: z.object({ id: uuidParam }) };
const email = z.string().trim().toLowerCase().email().max(254);
const text = (min, max) => z.string().trim().min(min).max(max);
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

// ---- Công khai ----
r.get('/health', c.health);
r.post(
  '/auth/login',
  authLimiter,
  validate({ body: z.object({ email, password: z.string().min(1).max(128) }) }),
  c.login,
);
r.post(
  '/auth/forgot-password',
  authLimiter,
  validate({ body: z.object({ email }) }),
  c.forgotPassword,
);
r.post(
  '/auth/reset-password',
  authLimiter,
  validate({ body: z.object({ token: z.string().min(16).max(128), newPassword: passwordSchema }) }),
  c.resetPassword,
);

// ---- Từ đây yêu cầu đăng nhập ----
r.use(authenticate);

r.get('/auth/me', c.me);
r.post(
  '/auth/change-password',
  authLimiter,
  validate({
    body: z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }),
  }),
  c.changePassword,
);

r.get('/categories', c.listCategories);
r.get(
  '/agents',
  staff,
  validate({ query: z.object({ departmentId: idParam.optional() }) }),
  c.listAgents,
);

r.get(
  '/tickets',
  validate({
    query: z.object({
      status: z.enum(STATUSES).optional(),
      priority: z.enum(PRIORITIES).optional(),
      categoryId: idParam.optional(),
      assigneeId: z.union([z.literal('none'), idParam]).optional(),
      mine: bool.optional(),
      q: z.string().trim().max(100).optional(),
      sort: z.enum(['createdAt', 'priority', 'updatedAt']).default('createdAt'),
      order: z.enum(['asc', 'desc']).default('desc'),
      ...pagingSchema,
    }),
  }),
  c.listTickets,
);
r.post(
  '/tickets',
  validate({
    body: z.object({
      title: text(5, 150),
      description: text(10, 5000),
      priority: z.enum(PRIORITIES).default('medium'),
      categoryId: idParam,
      isConfidential: z.boolean().default(false),
    }),
  }),
  c.createTicket,
);
r.get('/tickets/:id', validate(ticketParams), c.getTicket);
r.patch(
  '/tickets/:id',
  validate({
    ...ticketParams,
    body: z
      .object({
        status: z.enum(STATUSES),
        priority: z.enum(PRIORITIES),
        assigneeId: idParam.nullable(),
        categoryId: idParam,
      })
      .partial()
      .refine((v) => Object.keys(v).length > 0, 'Cần ít nhất một trường để cập nhật.'),
  }),
  c.updateTicket,
);

r.get(
  '/tickets/:id/comments',
  validate({
    ...ticketParams,
    query: z.object({
      ...pagingSchema,
      pageSize: z.coerce.number().int().min(1).max(100).default(50),
    }),
  }),
  c.listComments,
);
r.post(
  '/tickets/:id/comments',
  validate({
    ...ticketParams,
    body: z.object({ body: text(1, 2000), isInternal: z.boolean().default(false) }),
  }),
  c.createComment,
);

// Kiểm tra quyền trước khi nhận tệp
r.post(
  '/tickets/:id/attachments',
  validate(ticketParams),
  c.precheckAttachment,
  upload,
  c.uploadAttachment,
);
r.get('/attachments/:id/download', validate(idParams), c.downloadAttachment);

r.get('/dashboard/summary', c.dashboardSummary);

// ---- Admin ----
const admin = Router();
admin.use(adminOnly);
admin.get(
  '/users',
  validate({
    query: z.object({
      q: z.string().trim().max(100).optional(),
      role: z.enum(ROLES).optional(),
      isActive: bool.optional(),
      departmentId: idParam.optional(),
      ...pagingSchema,
    }),
  }),
  c.adminListUsers,
);
admin.post(
  '/users',
  validate({
    body: z.object({
      email,
      fullName: text(2, 120),
      role: z.enum(ROLES),
      departmentId: idParam.nullable().optional(),
      password: passwordSchema,
    }),
  }),
  c.adminCreateUser,
);
admin.patch(
  '/users/:id',
  validate({
    ...idParams,
    body: z
      .object({ role: z.enum(ROLES), isActive: z.boolean(), departmentId: idParam.nullable() })
      .partial()
      .refine((v) => Object.keys(v).length > 0, 'Cần ít nhất một trường để cập nhật.'),
  }),
  c.adminUpdateUser,
);
admin.post('/users/:id/unlock', validate(idParams), c.adminUnlockUser);
admin.get('/departments', c.adminListDepartments);
admin.post(
  '/departments',
  validate({ body: z.object({ name: text(2, 80) }) }),
  c.adminCreateDepartment,
);
admin.get('/categories', c.adminListCategories);
admin.post(
  '/categories',
  validate({ body: z.object({ name: text(2, 80) }) }),
  c.adminCreateCategory,
);
admin.get(
  '/audit-logs',
  validate({
    query: z
      .object({
        actorId: idParam.optional(),
        action: z.string().max(60).optional(),
        from: z.string().datetime({ offset: true }).optional(),
        to: z.string().datetime({ offset: true }).optional(),
        ...pagingSchema,
        pageSize: z.coerce.number().int().min(1).max(100).default(50),
      })
      .refine((v) => !v.from || !v.to || v.from <= v.to, {
        message: '"from" phải nhỏ hơn hoặc bằng "to".',
        path: ['from'],
      }),
  }),
  c.adminAuditLogs,
);
r.use('/admin', admin);

export default r;
