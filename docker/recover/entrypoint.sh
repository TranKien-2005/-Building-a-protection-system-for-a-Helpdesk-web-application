#!/bin/sh
# GĐ6 - RECOVER: khởi động container sao lưu. Ghi lịch cron từ BACKUP_CRON, chạy NGAY một bản sao lưu đầu tiên,
# rồi để crond chạy tiền cảnh. Biến PG* (vai trò chỉ đọc) được truyền cho tác vụ cron qua tệp env riêng (quyền 600).
set -eu
mkdir -p /backups
env | grep -E '^(PG|BACKUP_|TZ=)' | sed 's/^/export /; s/=\(.*\)$/="\1"/' > /root/.backup-env
chmod 600 /root/.backup-env
echo "${BACKUP_CRON} . /root/.backup-env && sh /scripts/backup.sh >> /backups/backup.log 2>&1" > /etc/crontabs/root
echo "backup: lịch cron '${BACKUP_CRON}', giữ ${BACKUP_KEEP} bản, đích /backups"

# Chờ CSDL sẵn sàng rồi sao lưu lần đầu
i=0
until pg_isready -q || [ "$i" -ge 30 ]; do i=$((i + 1)); sleep 2; done
sh /scripts/backup.sh >> /backups/backup.log 2>&1 || echo "backup: lần sao lưu đầu tiên lỗi, xem backups/backup.log" >&2
tail -n 1 /backups/backup.log || true

exec crond -f -l 8
