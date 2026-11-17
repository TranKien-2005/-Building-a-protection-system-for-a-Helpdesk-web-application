#!/bin/sh
# Khởi động api trong container: migration (idempotent) → seed nếu DB trống → chạy server.
set -e

if [ "${AUTO_MIGRATE:-true}" = "true" ]; then
  node src/db/migrate.js
fi

# seed.js tự bỏ qua khi đã có người dùng, nên khởi động lại không làm mất hay ghi đè dữ liệu.
# Đặt AUTO_SEED=false khi diễn tập khôi phục để DB trống không bị nạp lại dữ liệu giả.
if [ "${AUTO_SEED:-true}" = "true" ]; then
  node src/db/seed.js
fi

# Server chạy bằng vai trò DB quyền tối thiểu (DATABASE_URL). Kết nối bootstrap (MIGRATE_DATABASE_URL) chỉ dùng cho
# migrate/seed ở trên và được GỠ khỏi môi trường của tiến trình server, để lỗi ở tầng ứng dụng không lấy được nó.
exec env -u MIGRATE_DATABASE_URL node src/index.js
