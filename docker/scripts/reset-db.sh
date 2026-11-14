#!/usr/bin/env bash
# Đưa DB về trạng thái sạch: xóa toàn bộ bảng, chạy lại migration và nạp dữ liệu giả.
# Thêm --uploads để xóa luôn tệp đính kèm; --yes để bỏ qua bước hỏi xác nhận.
# Dùng: docker/scripts/reset-db.sh [--uploads] [--yes]
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

WIPE_UPLOADS=false; ASSUME_YES=false
for a in "$@"; do
  case "$a" in
    --uploads) WIPE_UPLOADS=true ;;
    --yes|-y) ASSUME_YES=true ;;
    *) echo "Tham số không hợp lệ: $a" >&2; exit 2 ;;
  esac
done

need_api
echo "Sắp XÓA TOÀN BỘ dữ liệu trong DB '$PGDB_' (volume itdesk_pgdata)$($WIPE_UPLOADS && echo ' và tệp trong itdesk_uploads')."
if ! $ASSUME_YES; then
  read -r -p "Gõ 'yes' để tiếp tục: " ans
  [ "$ans" = "yes" ] || { echo "Đã hủy."; exit 1; }
fi

compose exec -T db psql -v ON_ERROR_STOP=1 -U "$PGUSER_" -d "$PGDB_" \
  -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
$WIPE_UPLOADS && compose exec -T api sh -c 'find /app/uploads -mindepth 1 -delete'

compose exec -T api node src/db/migrate.js
compose exec -T api node src/db/seed.js --reset
echo "Hoàn tất: DB đã được đặt lại."
