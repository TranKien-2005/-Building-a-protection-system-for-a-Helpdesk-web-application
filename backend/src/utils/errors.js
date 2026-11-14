/** Lỗi nghiệp vụ có mã HTTP và mã lỗi theo api-contract. */
export class AppError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, code = 'VALIDATION_ERROR', details = []) =>
  new AppError(400, code, message, details);
export const unauthorized = (message = 'Bạn cần đăng nhập.') =>
  new AppError(401, 'UNAUTHENTICATED', message);
export const forbidden = (message = 'Bạn không có quyền thực hiện thao tác này.') =>
  new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Không tìm thấy dữ liệu.') =>
  new AppError(404, 'NOT_FOUND', message);
export const conflict = (message) => new AppError(409, 'CONFLICT', message);
