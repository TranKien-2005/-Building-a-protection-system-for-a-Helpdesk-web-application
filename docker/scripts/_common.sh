#!/usr/bin/env bash
# Dùng chung cho các script: xác định thư mục dự án, file env và lệnh compose.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

# Chọn file env (chế độ) bằng ENV_FILE; mặc định baseline
ENV_FILE="${ENV_FILE:-backend/.env.baseline}"
[ -f "$ENV_FILE" ] || { echo "Không thấy file env: $ENV_FILE" >&2; exit 1; }

compose() { docker compose --env-file "$ENV_FILE" "$@"; }

# Đọc POSTGRES_* từ file env (giá trị mặc định khớp docker-compose.yml)
read_var() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
PGUSER_="$(read_var POSTGRES_USER)"; PGUSER_="${PGUSER_:-itdesk}"
PGDB_="$(read_var POSTGRES_DB)";     PGDB_="${PGDB_:-itdesk}"

api_running() { [ -n "$(compose ps --status running -q api 2>/dev/null)" ]; }
need_api() { api_running || { echo "Dịch vụ api chưa chạy. Hãy chạy: docker compose --env-file $ENV_FILE up -d" >&2; exit 1; }; }
