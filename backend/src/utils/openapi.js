// Mô tả OpenAPI rút gọn (chỉ phục vụ ENABLE_SWAGGER); hợp đồng đầy đủ nằm ở docs/api-contract.md
const E = [
  ['get', '/health', 'Kiểm tra sức khỏe', false],
  ['post', '/auth/login', 'Đăng nhập', false],
  ['get', '/auth/me', 'Thông tin tài khoản hiện tại'],
  ['post', '/auth/change-password', 'Đổi mật khẩu'],
  ['post', '/auth/forgot-password', 'Quên mật khẩu', false],
  ['post', '/auth/reset-password', 'Đặt lại mật khẩu', false],
  ['get', '/categories', 'Danh mục đang bật'],
  ['get', '/agents', 'Danh sách kỹ thuật viên'],
  ['get', '/tickets', 'Danh sách ticket'],
  ['post', '/tickets', 'Tạo ticket'],
  ['get', '/tickets/{id}', 'Chi tiết ticket'],
  ['patch', '/tickets/{id}', 'Cập nhật ticket'],
  ['get', '/tickets/{id}/comments', 'Danh sách bình luận'],
  ['post', '/tickets/{id}/comments', 'Thêm bình luận'],
  ['post', '/tickets/{id}/attachments', 'Tải tệp đính kèm'],
  ['get', '/attachments/{id}/download', 'Tải tệp đính kèm về'],
  ['get', '/dashboard/summary', 'Tổng hợp dashboard'],
  ['get', '/admin/users', 'Danh sách người dùng'],
  ['post', '/admin/users', 'Tạo người dùng'],
  ['patch', '/admin/users/{id}', 'Cập nhật người dùng'],
  ['post', '/admin/users/{id}/unlock', 'Mở khóa tài khoản'],
  ['get', '/admin/departments', 'Danh sách phòng ban'],
  ['post', '/admin/departments', 'Tạo phòng ban'],
  ['get', '/admin/categories', 'Danh sách danh mục'],
  ['post', '/admin/categories', 'Tạo danh mục'],
  ['get', '/admin/audit-logs', 'Nhật ký kiểm toán'],
];

const paths = {};
for (const [method, path, summary, secured = true] of E) {
  const params = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
  paths[path] ??= {};
  paths[path][method] = {
    summary,
    parameters: params,
    ...(secured && { security: [{ bearer: [] }] }),
    responses: { 200: { description: 'Thành công' } },
  };
}

export const openApiSpec = {
  openapi: '3.0.3',
  info: { title: 'ITDesk API (lab)', version: '0.1.0' },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  },
  paths,
};
