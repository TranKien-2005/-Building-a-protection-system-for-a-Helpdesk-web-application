#!/bin/sh
# GĐ6 - RECOVER (PR.IP-4, RC.RP-1): tạo MỘT bản sao lưu đầy đủ. Chạy trong container `backup` (cron hoặc thủ công):
#   docker exec itdesk-backup-1 sh /scripts/backup.sh
# Dùng vai trò itdesk_backup (chỉ SELECT) -> bản sao lưu không thể làm thay đổi dữ liệu. Kết quả:
#   /backups/<YYYYmmddTHHMMSSZ>/ db.dump (pg_dump -Fc), uploads.tgz, counts.txt (số dòng mỗi bảng),
#   uploads.sha256 (băm từng tệp đính kèm), SHA256SUMS (băm các tệp trên), manifest.json
# Tính nhất quán: đếm số dòng TRƯỚC và SAU pg_dump; nếu khác (có ghi xen giữa) thì làm lại (tối đa 3 lần).
set -eu
ts="$(date -u +%Y%m%dT%H%M%SZ)"
tmp="/backups/.tmp-$ts"
dst="/backups/$ts"
mkdir -p "$tmp"
trap 'rm -rf "$tmp"' EXIT
t0="$(date +%s)"

COUNT_SQL="SELECT table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I', table_name), false, true, '')))[1]::text
FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"

consistent=false
for attempt in 1 2 3; do
  psql -X -At -c "$COUNT_SQL" > "$tmp/counts.before"
  pg_dump -Fc --no-password -f "$tmp/db.dump"
  psql -X -At -c "$COUNT_SQL" > "$tmp/counts.txt"
  if cmp -s "$tmp/counts.before" "$tmp/counts.txt"; then consistent=true; break; fi
  echo "backup: dữ liệu thay đổi trong lúc dump (lần $attempt), làm lại"
done
rm -f "$tmp/counts.before"

# Tệp đính kèm: nén + băm từng tệp (để kiểm tra toàn vẹn sau khi khôi phục)
tar czf "$tmp/uploads.tgz" -C /data/uploads .
(cd /data/uploads && find . -type f | sort | xargs -r sha256sum) > "$tmp/uploads.sha256"
(cd "$tmp" && sha256sum db.dump uploads.tgz counts.txt uploads.sha256) > "$tmp/SHA256SUMS"

t1="$(date +%s)"
db_bytes="$(wc -c < "$tmp/db.dump" | tr -d ' ')"
up_bytes="$(wc -c < "$tmp/uploads.tgz" | tr -d ' ')"
up_files="$(wc -l < "$tmp/uploads.sha256" | tr -d ' ')"
cat > "$tmp/manifest.json" <<EOF
{"id":"$ts","created_at":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","database":"$PGDATABASE","role":"$PGUSER","pg_dump":"$(pg_dump --version | awk '{print $3}')","db_dump_bytes":$db_bytes,"uploads_tgz_bytes":$up_bytes,"uploads_files":$up_files,"consistent_counts":$consistent,"duration_s":$((t1 - t0))}
EOF
mv "$tmp" "$dst"
trap - EXIT

# Giữ BACKUP_KEEP bản mới nhất
keep="${BACKUP_KEEP:-12}"
n="$(ls -1d /backups/2* 2>/dev/null | wc -l)"
if [ "$n" -gt "$keep" ]; then
  ls -1d /backups/2* | sort | head -n "$((n - keep))" | xargs -r rm -rf
fi

echo "{\"time\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"event\":\"backup_ok\",\"id\":\"$ts\",\"db_bytes\":$db_bytes,\"uploads_files\":$up_files,\"consistent\":$consistent,\"duration_s\":$((t1 - t0))}"
