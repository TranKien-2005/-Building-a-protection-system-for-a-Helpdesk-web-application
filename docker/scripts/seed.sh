#!/usr/bin/env bash
# Nạp dữ liệu giả. Mặc định bỏ qua nếu DB đã có người dùng; thêm --reset để xóa và nạp lại.
# Dùng: docker/scripts/seed.sh [--reset]
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
need_api
compose exec -T api node src/db/seed.js "$@"
