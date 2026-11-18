#!/usr/bin/env bash
# GĐ6 - Hàm dùng chung cho simulate-incident.sh và restore.sh (chạy trên máy host: Git Bash / WSL / Linux).
set -euo pipefail
# Git Bash: không tự đổi đường dẫn /... trong tham số docker (chỉ áp dụng cho docker, curl vẫn cần đổi /dev/null)
docker() { MSYS_NO_PATHCONV=1 command docker "$@"; }

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
ENV_FILE="${ENV_FILE:-backend/.env.hardened}"
BACKUP_DIR="$ROOT/backups"
RAW_DIR="$ROOT/docs/recover/raw"
DB_C="${DB_C:-itdesk-db-1}"
API_C="${API_C:-itdesk-api-1}"
WEB_C="${WEB_C:-itdesk-web-1}"
BK_C="${BK_C:-itdesk-backup-1}"
BASE_URL="${BASE_URL:-http://localhost:8080}"
SEED_PW="${SEED_PASSWORD:-Lab#Itdesk2026}"

envval() { # đọc một biến từ file env (bỏ chú thích cuối dòng và dấu nháy)
  local v
  v="$(grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//; s/^["'\'']//; s/["'\'']$//')"
  printf '%s' "${v:-$2}"
}
[ -f "$ENV_FILE" ] || { echo "Không thấy $ENV_FILE (đặt ENV_FILE=...)"; exit 2; }
PG_USER="$(envval POSTGRES_USER itdesk)"
PG_DB="$(envval POSTGRES_DB itdesk)"

now_s() { date +%s.%N | cut -c1-14; }                       # giây, 3 chữ số thập phân
iso() { date -u -d "@${1%.*}" +%Y-%m-%dT%H:%M:%SZ; }
vn() { TZ='UTC-7' date -d "@${1%.*}" '+%H:%M:%S %d/%m/%Y'; }
secs() { awk -v a="$1" -v b="$2" 'BEGIN { printf "%.1f", b - a }'; }
say() { printf '\033[1;36m[%s]\033[0m %s\n' "$(TZ='UTC-7' date +%H:%M:%S)" "$*"; }
ok() { printf '   \033[1;32mOK\033[0m %s\n' "$*"; }
bad() { printf '   \033[1;31mLỖI\033[0m %s\n' "$*"; }

psql_su() { docker exec -i "$DB_C" psql -X -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" "$@"; }   # bootstrap (socket nội bộ)
psql_ro() { docker exec -i "$BK_C" psql -X -v ON_ERROR_STOP=1 "$@"; }                            # vai trò sao lưu chỉ đọc

COUNT_SQL="SELECT table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I', table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"

latest_backup() { ls -1d "$BACKUP_DIR"/2* 2>/dev/null | sort | tail -n 1; }
backup_epoch() { # thời điểm tạo bản sao lưu từ tên thư mục YYYYmmddTHHMMSSZ
  local id; id="$(basename "$1")"
  date -u -d "${id:0:4}-${id:4:2}-${id:6:2} ${id:9:2}:${id:11:2}:${id:13:2}" +%s
}
notify() { [ "${NO_NOTIFY:-}" = 1 ] && return 0; node "$ROOT/docker/recover/notify.mjs" "$1" >/dev/null 2>&1 || true; }   # Telegram (RC.CO-3), tùy chọn

api_token() { # đăng nhập qua WAF, in JWT (rỗng nếu thất bại)
  local r
  r="$(curl -s -X POST "$BASE_URL/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"$SEED_PW\"}" || true)"
  printf '%s' "$r" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p'
}
