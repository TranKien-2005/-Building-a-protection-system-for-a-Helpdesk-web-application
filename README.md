# ITDesk

Hệ thống Helpdesk/ticket nội bộ, dùng làm đối tượng cho đồ án An ninh mang.
**Chỉ chạy trong lab, dữ liệu hoàn toàn giả, không đưa ra Internet.**

- Back-end: [backend/README.md](backend/README.md) · Front-end: [frontend/README.md](frontend/README.md)
- Hợp đồng API: [docs/api-contract.md](docs/api-contract.md)

## Chạy toàn bộ hệ thống bằng Docker Compose

Yêu cầu: Docker Desktop (hoặc Docker Engine + Compose v2). Chạy các lệnh từ thư mục `itdesk/`.

```bash
# Chế độ BASELINE: cấu hình dễ dãi (mốc "trước khi bảo vệ")
docker compose --env-file backend/.env.baseline up -d --build

# Chế độ HARDENED: rate limit, khóa tài khoản, lỗi gọn, helmet, JWT 30 phút...
docker compose --env-file backend/.env.hardened up -d --build
```

Mở **http://localhost:8080** để vào trang đăng nhập. Lần đầu khởi động, api tự chạy migration và nạp dữ liệu giả.
Tài khoản thử (mật khẩu = `SEED_PASSWORD` trong file env): `admin@itdesk.test`, `agent1@itdesk.test`, `nv1@itdesk.test`.

Đổi chế độ: chạy lại lệnh `up -d` với file env kia (api được tạo lại, **dữ liệu giữ nguyên** vì dùng chung volume).

```bash
docker compose --env-file backend/.env.baseline ps          # trạng thái và healthcheck
docker compose --env-file backend/.env.baseline logs -f api # log api (JSON)
docker compose --env-file backend/.env.baseline down        # dừng, GIỮ dữ liệu
docker compose --env-file backend/.env.baseline down -v     # dừng và XÓA dữ liệu (volume)
```

> `--env-file` phải có trong mọi lệnh `docker compose` (kể cả `ps`, `logs`, `down`), nếu không Compose báo thiếu `POSTGRES_PASSWORD`/`JWT_SECRET`.

### Kiến trúc

```
trình duyệt ──► web (nginx, cổng 8080, điểm vào duy nhất)
                 ├─ /       → bản build React
                 └─ /api/   → api (Node.js, cổng 4000, chỉ trong mạng nội bộ)
                                └─ db (PostgreSQL 16, chỉ trong mạng nội bộ)
```

Chỉ `web` publish cổng ra máy host. Khi thêm WAF: cho WAF giữ cổng 8080, chuyển `web` sang `expose`, và đặt `TRUST_PROXY_HOPS=2`; cách truy cập không đổi.

### Volume (tên cố định, dễ sao lưu/khôi phục)

| Volume | Gắn vào | Nội dung |
|---|---|---|
| `itdesk_pgdata` | db: `/var/lib/postgresql/data` | Dữ liệu PostgreSQL |
| `itdesk_uploads` | api: `/app/uploads` | Tệp đính kèm |
| `itdesk_logs` | api: `/var/log/itdesk` | `app.log` (JSON) cho giám sát |

```bash
# Ví dụ sao lưu thô một volume
docker run --rm -v itdesk_uploads:/data -v "$PWD":/backup alpine tar czf /backup/uploads.tgz -C /data .
```

### Script quản trị (docker/scripts, chạy bằng Git Bash hoặc WSL)

Chọn chế độ bằng biến `ENV_FILE` (mặc định `backend/.env.baseline`).

| Lệnh | Việc |
|---|---|
| `docker/scripts/migrate.sh` | Áp dụng migration chưa chạy |
| `docker/scripts/seed.sh [--reset]` | Nạp dữ liệu giả (bỏ qua nếu đã có dữ liệu; `--reset` xóa và nạp lại) |
| `docker/scripts/reset-db.sh [--uploads] [--yes]` | Xóa toàn bộ bảng, migrate lại và seed lại (có hỏi xác nhận) |

Ví dụ: `ENV_FILE=backend/.env.hardened docker/scripts/reset-db.sh`

### Lưu ý

- Mật khẩu DB (`POSTGRES_PASSWORD`) chỉ có tác dụng khi volume `pgdata` được tạo lần đầu; **giữ giống nhau** giữa hai file env.
- Bộ đếm đăng nhập sai nằm trong DB: chuyển từ baseline sang hardened, tài khoản đã sai nhiều lần có thể bị khóa ngay. Dùng `reset-db.sh` hoặc đăng nhập admin để mở khóa.
- `AUTO_SEED=true` chỉ nạp khi DB chưa có người dùng. Khi diễn tập khôi phục (xóa dữ liệu rồi restore), đặt `AUTO_SEED=false` để DB trống không bị nạp lại dữ liệu giả.
- Tham số Compose khác (cổng, `TRUST_PROXY_HOPS`...) xem [.env.example](.env.example).

## Chạy không dùng Docker (phát triển)

Xem [backend/README.md](backend/README.md) và [frontend/README.md](frontend/README.md): cần PostgreSQL riêng, `npm run migrate && npm run seed && npm start` rồi `npm run dev` ở frontend.

Lint/format: `npm run lint` và `npm run format` trong từng thư mục.
