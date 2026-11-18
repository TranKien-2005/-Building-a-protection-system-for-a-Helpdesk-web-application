#!/usr/bin/env bash
# GĐ6 - Kịch bản SỰ CỐ MẤT/SỬA DỮ LIỆU để diễn tập khôi phục. CHỈ CHẠY TRONG LAB (dữ liệu giả, container cục bộ).
#   bash docker/recover/simulate-incident.sh            (mặc định ENV_FILE=backend/.env.hardened)
# Các bước:
#   1. Tạo 1 ticket MỚI qua API (dữ liệu phát sinh SAU bản sao lưu cuối) -> dùng để minh họa RPO (dữ liệu sẽ mất)
#   2. Chụp số dòng mỗi bảng ngay trước sự cố -> backups/.incident.json
#   3. "Kẻ xấu có quyền CSDL" phá dữ liệu: sửa tiêu đề/nội dung mọi ticket, xóa toàn bộ bình luận và đính kèm,
#      xóa các tệp đính kèm trong volume uploads
source "$(dirname "$0")/_lib.sh"

last="$(latest_backup)"
[ -n "$last" ] || { echo "Chưa có bản sao lưu nào. Bật docker-compose.recover.yml trước."; exit 2; }
say "Bản sao lưu gần nhất: $(basename "$last") ($(vn "$(backup_epoch "$last")") giờ VN)"

say "Bước 1: tạo dữ liệu mới SAU bản sao lưu (ticket của employee1)"
tok="$(api_token employee1@itdesk.local)"
[ -n "$tok" ] || { bad "Đăng nhập employee1 thất bại (IP máy host có đang bị Fail2ban chặn?)"; exit 1; }
code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE_URL/api/tickets" -H "Authorization: Bearer $tok" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Ticket tao SAU ban sao luu cuoi","description":"Ticket nay duoc tao sau lan sao luu gan nhat de minh hoa RPO.","priority":"medium","categoryId":1}')"
ok "Tạo ticket mới: HTTP $code"

say "Bước 2: ghi nhận số dòng ngay trước sự cố"
t_inc="$(now_s)"
counts="$(psql_ro -At -c "$COUNT_SQL" | tr -d '\r' | awk -F'|' '{printf "%s\"%s\":%s", (NR>1?",":""), $1, $2}')"
files="$(docker exec "$API_C" sh -c 'ls -1 /app/uploads | wc -l' | tr -d ' \r')"
echo "{\"incident_at\":\"$(iso "$t_inc")\",\"incident_epoch\":$t_inc,\"last_backup\":\"$(basename "$last")\",\"counts\":{$counts},\"upload_files\":$files}" \
  > "$BACKUP_DIR/.incident.json"
ok "Lưu $BACKUP_DIR/.incident.json"

say "Bước 3: SỰ CỐ - phá hoại dữ liệu (lab)"
psql_su -q <<'SQL'
UPDATE tickets SET title = '[DU LIEU BI PHA HOAI]', description = 'Noi dung da bi sua trai phep (dien tap lab).';
DELETE FROM comments;
DELETE FROM attachments;
SQL
docker exec "$API_C" sh -c 'find /app/uploads -type f -delete'
ok "Đã sửa mọi ticket, xóa bình luận, đính kèm và tệp tải lên"

say "Hiện trạng sau sự cố:"
psql_ro -c "SELECT (SELECT count(*) FROM tickets) AS tickets, (SELECT count(*) FROM tickets WHERE title LIKE '[DU LIEU%') AS ticket_bi_sua, (SELECT count(*) FROM comments) AS comments, (SELECT count(*) FROM attachments) AS attachments"
echo "   Tệp trong uploads: $(docker exec "$API_C" sh -c 'ls -1 /app/uploads | wc -l' | tr -d ' \r')"
echo
echo "Mở $BASE_URL (đăng nhập admin) để xem hậu quả. Khôi phục: bash docker/recover/restore.sh"
