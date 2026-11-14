import { z } from 'zod';
import { config } from '../config/index.js';

// Thông báo lỗi zod bằng tiếng Việt
z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case 'invalid_type':
      return {
        message:
          issue.received === 'undefined' ? 'Trường này là bắt buộc.' : 'Kiểu dữ liệu không hợp lệ.',
      };
    case 'too_small':
      return {
        message:
          issue.type === 'string'
            ? `Tối thiểu ${issue.minimum} ký tự.`
            : `Giá trị tối thiểu là ${issue.minimum}.`,
      };
    case 'too_big':
      return {
        message:
          issue.type === 'string'
            ? `Tối đa ${issue.maximum} ký tự.`
            : `Giá trị tối đa là ${issue.maximum}.`,
      };
    case 'invalid_string':
      if (issue.validation === 'email') return { message: 'Email không hợp lệ.' };
      if (issue.validation === 'uuid') return { message: 'Mã định danh không hợp lệ.' };
      return { message: 'Chuỗi không hợp lệ.' };
    case 'invalid_enum_value':
      return { message: `Giá trị phải thuộc: ${issue.options.join(', ')}.` };
    default:
      return { message: ctx.defaultError };
  }
});

export const STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const ROLES = ['employee', 'agent', 'admin'];

export const idParam = z.coerce.number().int().positive();
export const uuidParam = z.string().uuid();

/** Chính sách mật khẩu lấy từ cấu hình. */
export const passwordSchema = z
  .string()
  .min(config.password.minLength, `Mật khẩu tối thiểu ${config.password.minLength} ký tự.`)
  .max(128, 'Mật khẩu tối đa 128 ký tự.')
  .superRefine((v, ctx) => {
    if (!config.password.requireComplexity) return;
    if (!/[a-z]/.test(v) || !/[A-Z]/.test(v) || !/\d/.test(v)) {
      ctx.addIssue({ code: 'custom', message: 'Mật khẩu phải gồm chữ hoa, chữ thường và số.' });
    }
  });

export const pagingSchema = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const SLA_HOURS = { urgent: 4, high: 8, medium: 24, low: 72 };

export const TRANSITIONS = {
  open: ['in_progress', 'closed'],
  in_progress: ['waiting', 'resolved'],
  waiting: ['in_progress', 'resolved'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};

export const meta = (page, pageSize, total) => ({ page, pageSize, total });
