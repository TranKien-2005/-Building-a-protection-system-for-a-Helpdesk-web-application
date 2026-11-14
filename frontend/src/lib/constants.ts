import type { Priority, Role, Status } from '@/api/types';

export const STATUSES: Status[] = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];

export const STATUS_LABEL: Record<Status, string> = {
  open: 'Mới mở',
  in_progress: 'Đang xử lý',
  waiting: 'Chờ phản hồi',
  resolved: 'Đã giải quyết',
  closed: 'Đã đóng',
};
export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};
export const ROLE_LABEL: Record<Role, string> = {
  employee: 'Nhân viên',
  agent: 'Kỹ thuật viên',
  admin: 'Quản trị viên',
};

export const STATUS_STYLE: Record<Status, string> = {
  open: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
  in_progress: 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300',
  waiting: 'bg-orange-100 text-orange-900 dark:bg-orange-500/15 dark:text-orange-300',
  resolved: 'bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300',
  closed: 'bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300',
};
export const STATUS_DOT: Record<Status, string> = {
  open: 'bg-blue-500',
  in_progress: 'bg-amber-500',
  waiting: 'bg-orange-500',
  resolved: 'bg-green-500',
  closed: 'bg-slate-400',
};
export const STATUS_HEX: Record<Status, string> = {
  open: '#3B82F6',
  in_progress: '#F59E0B',
  waiting: '#F97316',
  resolved: '#22C55E',
  closed: '#94A3B8',
};

// Từ nhạt đến đỏ
export const PRIORITY_STYLE: Record<Priority, string> = {
  low: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
  medium: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  high: 'bg-orange-100 text-orange-900 dark:bg-orange-500/20 dark:text-orange-300',
  urgent: 'bg-red-600 text-white dark:bg-red-500/90',
};

// Chuyển trạng thái hợp lệ (khớp back-end)
export const TRANSITIONS: Record<Status, Status[]> = {
  open: ['in_progress', 'closed'],
  in_progress: ['waiting', 'resolved'],
  waiting: ['in_progress', 'resolved'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};

// Tệp đính kèm (khớp ALLOWED_UPLOAD_TYPES mặc định của back-end hardened)
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const UPLOAD_MAX_FILES = 5;
export const UPLOAD_TYPES: Record<string, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt', '.log'],
};

export const AUDIT_ACTIONS: Record<string, string> = {
  login_success: 'Đăng nhập thành công',
  login_failed: 'Đăng nhập thất bại',
  account_locked: 'Khóa tài khoản',
  password_changed: 'Đổi mật khẩu',
  password_reset_requested: 'Yêu cầu đặt lại mật khẩu',
  password_reset: 'Đặt lại mật khẩu',
  role_changed: 'Đổi vai trò',
  user_created: 'Tạo người dùng',
  user_activated: 'Kích hoạt tài khoản',
  user_deactivated: 'Vô hiệu hóa tài khoản',
  user_department_changed: 'Đổi phòng ban',
  user_unlocked: 'Mở khóa tài khoản',
  ticket_created: 'Tạo ticket',
  ticket_status_changed: 'Đổi trạng thái ticket',
  ticket_assigned: 'Giao ticket',
  ticket_updated: 'Cập nhật ticket',
  confidential_ticket_viewed: 'Xem ticket mật',
  comment_created: 'Thêm bình luận',
  attachment_uploaded: 'Tải tệp lên',
  attachment_downloaded: 'Tải tệp xuống',
  department_created: 'Tạo phòng ban',
  category_created: 'Tạo danh mục',
  forbidden_access: 'Truy cập bị từ chối',
};
// Hành động đáng chú ý về bảo mật: tô nổi trong audit log
export const AUDIT_WARN = new Set([
  'login_failed',
  'account_locked',
  'role_changed',
  'forbidden_access',
  'confidential_ticket_viewed',
  'user_deactivated',
]);
