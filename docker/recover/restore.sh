#!/usr/bin/env bash
# GĐ6 - RECOVER (RC.RP-1, RC.IM-1, RC.CO-3): KHÔI PHỤC từ bản sao lưu và đo RTO/RPO. Chạy trên máy host (Git Bash/WSL).
#   bash docker/recover/restore.sh            # bản sao lưu mới nhất
#   bash docker/recover/restore.sh 20261117T141243Z
# Các bước: 1 kiểm tra SHA-256 bản sao lưu -> 2 giữ lại audit_logs phát sinh sau bản sao lưu (bằng chứng sự cố)
#   -> 3 dừng api (bảo trì) -> 4 pg_restore (một giao dịch) -> 5 khôi phục uploads -> 6 kiểm tra toàn vẹn
#   -> 7 nạp lại audit_logs đã giữ + ghi sự kiện data_restored -> 8 bật api, chờ sẵn sàng -> 9 kiểm thử chức năng
# Kết quả đo: docs/recover/raw/restore-<thời điểm>.json
source "$(dirname "$0")/_lib.sh"
mkdir -p "$RAW_DIR"

src="${1:-latest}"
inc_epoch=""
if [ -f "$BACKUP_DIR/.incident.json" ]; then
  inc_epoch="$(sed -n 's/.*"incident_epoch":\([0-9.]*\).*/\1/p' "$BACKUP_DIR/.incident.json")"
fi
if [ "$src" = latest ]; then
  # Bản sao lưu mới nhất TRƯỚC thời điểm sự cố (cron có thể đã sao lưu cả dữ liệu đã bị phá sau sự cố)
  dir=""
  for d in $(ls -1d "$BACKUP_DIR"/2* 2>/dev/null | sort -r); do
    if [ -z "$inc_epoch" ] || [ "$(backup_epoch "$d")" -lt "${inc_epoch%.*}" ]; then dir="$d"; break; fi
  done
else dir="$BACKUP_DIR/$src"; fi
[ -n "$dir" ] && [ -f "$dir/manifest.json" ] || { echo "Không tìm thấy bản sao lưu: $src"; exit 2; }
bid="$(basename "$dir")"
b_epoch="$(backup_epoch "$dir")"

T0="$(now_s)"
say "BẮT ĐẦU KHÔI PHỤC từ bản sao lưu $bid (tạo lúc $(vn "$b_epoch") giờ VN)"
notify "♻️ [RECOVER] Bắt đầu khôi phục từ bản sao lưu $bid. Hệ thống tạm dừng để bảo trì. NIST CSF 1.1: RC.RP-1, RC.CO-3"
fail() { bad "$1"; notify "❌ [RECOVER] Khôi phục THẤT BẠI ở bước: $1"; exit 1; }

# 1) Toàn vẹn bản sao lưu
say "1. Kiểm tra SHA-256 các tệp sao lưu"
(cd "$dir" && sha256sum -c SHA256SUMS) || fail "bản sao lưu bị hỏng hoặc bị sửa (SHA-256 không khớp)"
ok "SHA256SUMS khớp"

# 2) Giữ bằng chứng: audit_logs ghi SAU thời điểm sao lưu sẽ bị pg_restore xóa -> xuất ra trước
say "2. Giữ lại audit_logs phát sinh sau bản sao lưu (bằng chứng sự cố)"
preserved="$RAW_DIR/audit-preserved-$(date -u +%Y%m%dT%H%M%SZ).csv"
psql_su -c "COPY (SELECT actor_id, action, entity_type, entity_id, ip, user_agent, metadata, created_at FROM audit_logs WHERE created_at > to_timestamp($b_epoch) ORDER BY id) TO STDOUT WITH CSV" > "$preserved"
n_pres="$(grep -c '' "$preserved" || true)"
ok "$n_pres dòng -> ${preserved#$ROOT/}"

# 3) Dừng api
say "3. Dừng api (người dùng thấy lỗi 502 trong lúc bảo trì)"
T_down="$(now_s)"
docker stop "$API_C" >/dev/null && ok "api đã dừng"

# 4) CSDL
say "4. pg_restore --clean (một giao dịch: lỗi thì không thay đổi gì)"
t4="$(now_s)"
docker exec -i "$DB_C" pg_restore -U "$PG_USER" -d "$PG_DB" --clean --if-exists --single-transaction --exit-on-error \
  < "$dir/db.dump" || { docker start "$API_C" >/dev/null; fail "pg_restore"; }
ok "CSDL đã khôi phục ($(secs "$t4" "$(now_s)") s)"

# 5) Tệp đính kèm
say "5. Khôi phục volume uploads"
docker run --rm -i -v itdesk_uploads:/data alpine:latest sh -c 'find /data -mindepth 1 -delete && tar xzf - -C /data' \
  < "$dir/uploads.tgz" || fail "khôi phục uploads"
ok "uploads đã khôi phục"

# 6) Kiểm tra toàn vẹn (api đang dừng nên số liệu không bị ghi xen)
say "6. Kiểm tra toàn vẹn sau khôi phục"
integrity=true
psql_ro -At -c "$COUNT_SQL" | tr -d '\r' > "$RAW_DIR/.counts-after"
if diff <(tr -d '\r' < "$dir/counts.txt") "$RAW_DIR/.counts-after" >/dev/null; then
  ok "Số dòng $(wc -l < "$RAW_DIR/.counts-after" | tr -d ' ') bảng khớp đúng với bản sao lưu"
else
  integrity=false; bad "Số dòng KHÁC bản sao lưu:"; diff <(tr -d '\r' < "$dir/counts.txt") "$RAW_DIR/.counts-after" || true
fi
docker exec "$BK_C" sh -c 'cd /data/uploads && find . -type f | sort | xargs -r sha256sum' | tr -d '\r' > "$RAW_DIR/.uploads-after"
if diff <(tr -d '\r' < "$dir/uploads.sha256") "$RAW_DIR/.uploads-after" >/dev/null; then
  ok "SHA-256 của $(wc -l < "$RAW_DIR/.uploads-after" | tr -d ' ') tệp đính kèm khớp"
else
  integrity=false; bad "Tệp đính kèm khác bản sao lưu"
fi
missing=0
while read -r f; do
  if [ -n "$f" ] && ! grep -q " \./$f\$" "$RAW_DIR/.uploads-after"; then missing=$((missing + 1)); fi
done < <(psql_ro -At -c 'SELECT stored_name FROM attachments' | tr -d '\r')
if [ "$missing" = 0 ]; then ok "Mọi bản ghi attachments đều có tệp tương ứng"; else integrity=false; bad "$missing bản ghi attachments thiếu tệp"; fi
bad_titles="$(psql_ro -At -c "SELECT count(*) FROM tickets WHERE title LIKE '[DU LIEU%'" | tr -d '\r')"
[ "$bad_titles" = 0 ] && ok "Không còn ticket bị sửa trái phép" || { integrity=false; bad "$bad_titles ticket vẫn bị sửa"; }
rm -f "$RAW_DIR/.counts-after" "$RAW_DIR/.uploads-after"

# 7) Nạp lại bằng chứng + ghi nhận việc khôi phục
say "7. Nạp lại $n_pres dòng audit_logs đã giữ + ghi sự kiện data_restored"
if [ "$n_pres" -gt 0 ]; then
  psql_su -c "COPY audit_logs (actor_id, action, entity_type, entity_id, ip, user_agent, metadata, created_at) FROM STDIN WITH CSV" < "$preserved" >/dev/null
fi
psql_su -q -c "INSERT INTO audit_logs (action, entity_type, entity_id, metadata) VALUES ('data_restored', 'backup', '$bid', '{\"by\":\"restore.sh\",\"preserved_audit_rows\":$n_pres}')"
ok "Xong"

# 8) Bật lại api
say "8. Khởi động api và chờ sẵn sàng"
docker start "$API_C" >/dev/null
for _ in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$API_C")" = healthy ] && break; sleep 1
done
code=000
for i in $(seq 1 20); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/health" || true)"
  [ "$code" = 200 ] && break
  [ "$i" = 5 ] && docker restart "$WEB_C" >/dev/null   # web giữ IP cũ của api -> nạp lại
  sleep 1
done
[ "$code" = 200 ] || fail "api không sẵn sàng (/api/health = $code)"
ok "/api/health = 200"

# 9) Kiểm thử chức năng
say "9. Kiểm thử chức năng: đăng nhập admin, đọc danh sách ticket"
tok="$(api_token admin@itdesk.local)"
[ -n "$tok" ] || fail "đăng nhập admin sau khôi phục"
tcode="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $tok" "$BASE_URL/api/tickets?pageSize=5")"
[ "$tcode" = 200 ] || fail "GET /api/tickets = $tcode"
ok "Đăng nhập 200, GET /api/tickets 200"
T_end="$(now_s)"

# Số liệu
rto="$(secs "$T0" "$T_end")"
down="$(secs "$T_down" "$T_end")"
rpo="n/a"; since_inc="n/a"; lost_json="{}"
if [ -n "$inc_epoch" ]; then
  rpo="$(secs "$b_epoch" "$inc_epoch")"
  since_inc="$(secs "$inc_epoch" "$T_end")"
  lost_json="$(psql_ro -At -c "$COUNT_SQL" | tr -d '\r' | awk -F'|' -v inc="$(cat "$BACKUP_DIR/.incident.json")" '
    { if (match(inc, "\"" $1 "\":[0-9]+")) { v = substr(inc, RSTART, RLENGTH); sub(/.*:/, "", v);
        d = v - $2; if ($1 != "audit_logs" && d > 0) { printf "%s\"%s\":%d", (n++ ? "," : ""), $1, d } } }
    END { }' | sed 's/^/{/; s/$/}/')"
fi
out="$RAW_DIR/restore-$(date -u +%Y%m%dT%H%M%SZ).json"
cat > "$out" <<EOF
{"backup":"$bid","backup_created":"$(iso "$b_epoch")","incident_at":"$( [ -n "$inc_epoch" ] && iso "$inc_epoch" || echo n/a)","restore_started":"$(iso "$T0")","restore_finished":"$(iso "$T_end")","rto_restore_s":$rto,"downtime_api_s":$down,"since_incident_s":"$since_inc","rpo_s":"$rpo","integrity_ok":$integrity,"preserved_audit_rows":$n_pres,"rows_lost_after_backup":$lost_json}
EOF

echo
say "KẾT QUẢ"
printf '   - %s: %s\n' "Bản sao lưu dùng" "$bid ($(vn "$b_epoch"))" \
  "RTO đo được (bắt đầu -> chạy lại + kiểm tra)" "$rto giây" \
  "Thời gian api ngừng phục vụ" "$down giây" \
  "Từ lúc sự cố đến khi phục hồi" "$since_inc giây" \
  "RPO (sự cố - bản sao lưu cuối)" "$rpo giây" \
  "Dữ liệu mất (phát sinh sau bản sao lưu)" "$lost_json" \
  "Toàn vẹn" "$([ "$integrity" = true ] && echo ĐẠT || echo KHÔNG ĐẠT)" \
  "Kết quả lưu" "${out#$ROOT/}"
notify "✅ [RECOVER] Khôi phục xong từ $bid. RTO $rto s, RPO $rpo s, toàn vẹn: $([ "$integrity" = true ] && echo ĐẠT || echo KHÔNG ĐẠT). Hệ thống hoạt động lại. NIST CSF 1.1: RC.RP-1, RC.CO-3"
[ "$integrity" = true ]
