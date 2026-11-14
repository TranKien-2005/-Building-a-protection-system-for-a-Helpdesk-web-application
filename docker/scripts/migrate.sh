#!/usr/bin/env bash
# Áp dụng các migration chưa chạy (idempotent) trong container api.
# Dùng: ENV_FILE=backend/.env.hardened docker/scripts/migrate.sh
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
need_api
compose exec -T api node src/db/migrate.js
