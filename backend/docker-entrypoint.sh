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

exec node src/index.js
