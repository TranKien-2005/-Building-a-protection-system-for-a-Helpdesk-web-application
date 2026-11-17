# ITDesk

Hệ thống Helpdesk/ticket nội bộ, dùng làm đối tượng cho đồ án An ninh mạng.
**Chỉ chạy trong lab, dữ liệu hoàn toàn giả, không đưa ra Internet.**

- Kiến trúc, tài sản, sơ đồ ER: [docs/architecture.md](docs/architecture.md)
- Hợp đồng API: [docs/api-contract.md](docs/api-contract.md) · Kết quả kiểm thử và `npm audit`: [docs/quality-report.md](docs/quality-report.md)
- Gợi ý ảnh chụp cho báo cáo: [docs/screenshots.md](docs/screenshots.md)
- Back-end: [backend/README.md](backend/README.md) · Front-end: [frontend/README.md](frontend/README.md)

## 1. Yêu cầu hệ thống

| Hạng mục | Yêu cầu |
|---|---|
| Hệ điều hành | Windows 10/11, macOS hoặc Linux |
| Docker | Docker Desktop 4.x hoặc Docker Engine 24+ kèm **Compose v2** (`docker compose version`) |
| Tài nguyên | 4 GB RAM trống, khoảng 3 GB ổ đĩa (ảnh và volume), mạng để tải ảnh lần đầu |
| Cổng | **8080** trên máy host phải còn trống (đổi bằng `WEB_PORT`, xem [.env.example](.env.example)) |
| Công cụ | Git. Để chạy script trong `docker/scripts`: Git Bash hoặc WSL (Windows) / bash (macOS, Linux) |

Không cần cài Node.js hay PostgreSQL để chạy bằng Docker.

## 2. Chạy nhanh (khoảng 5 phút, lần đầu cần tải ảnh)

```bash
git clone <địa-chỉ-repo> && cd <repo>/itdesk     # hoặc mở thư mục itdesk/ có sẵn
docker compose --env-file backend/.env.baseline up -d --build
```

Chờ khoảng 1 phút cho đến khi cả 3 container `healthy` (`docker compose --env-file backend/.env.baseline ps`), rồi mở **http://localhost:8080** và đăng nhập bằng một tài khoản ở mục 4.

Lần đầu khởi động, api tự chạy migration và nạp dữ liệu giả. Các lần sau dữ liệu được giữ nguyên.

## 3. Hai chế độ chạy

Cùng một mã nguồn, chỉ khác file cấu hình. Chế độ nào cũng phải có `--env-file` trong **mọi** lệnh `docker compose` (kể cả `ps`, `logs`, `down`), nếu không Compose báo thiếu `POSTGRES_PASSWORD`/`JWT_SECRET`.

| | Baseline (mốc "trước khi bảo vệ") | Hardened (sau khi bảo vệ) |
|---|---|---|
| Lệnh | `docker compose --env-file backend/.env.baseline up -d --build` | `docker compose --env-file backend/.env.hardened up -d --build` |
| JWT | 30 ngày | 30 phút |
| Rate limit | Tắt | Bật (đăng nhập tối đa 10 lần/phút/IP) |
| Khóa tài khoản | Sau 1000 lần sai | Sau 5 lần sai |
| Mật khẩu | Tối thiểu 6 ký tự | Tối thiểu 10 ký tự, có độ phức tạp |
| Lỗi chi tiết, Swagger `/api/docs` | Bật | Tắt |
| Header bảo mật | Tối thiểu | Đầy đủ (CSP, HSTS...) |
| Giới hạn upload | 20 MB | 5 MB |

Đổi chế độ: chạy lại lệnh `up -d` với file env kia. Api được tạo lại, **dữ liệu giữ nguyên** vì dùng chung volume.

```bash
docker compose --env-file backend/.env.baseline ps          # trạng thái và healthcheck
docker compose --env-file backend/.env.baseline restart     # khởi động lại, dữ liệu còn nguyên
docker compose --env-file backend/.env.baseline down        # dừng, GIỮ dữ liệu
docker compose --env-file backend/.env.baseline down -v     # dừng và XÓA toàn bộ dữ liệu (volume)
```

> **Từ GĐ3b:** các tệp env cần thêm `APP_DB_PASSWORD` và `BACKUP_DB_PASSWORD` (vai trò PostgreSQL quyền tối thiểu; mẫu ở `.env.example`), nếu thiếu `docker compose` báo lỗi. Biến `WEB_BIND` chọn giao diện mạng của cổng công khai (`127.0.0.1` ở hardened). Chi tiết: [docs/protect/README.md](docs/protect/README.md).

### Chế độ có WAF (tùy chọn)

Thêm lớp Nginx + ModSecurity + OWASP CRS đứng trước web; cổng truy cập vẫn là http://localhost:8080. Dùng thêm file `docker-compose.waf.yml` (không có file này thì hệ thống chạy như cũ, không có WAF):

```bash
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
```

Cách đổi chế độ chặn/chỉ ghi log, mức paranoia, vị trí audit log, các trường JSON và cách chạy kiểm thử: xem [docs/protect/README.md](docs/protect/README.md).

## 4. Tài khoản demo (chỉ dùng trong lab)

Mật khẩu mọi tài khoản là giá trị `SEED_PASSWORD` trong file env: **`Lab#Itdesk2026`** (cố định cho lab).

| Email | Vai trò | Phòng ban |
|---|---|---|
| admin@itdesk.local | admin | IT |
| agent1@itdesk.local | agent (Trần Thị Bình) | IT |
| agent2@itdesk.local | agent (Lê Quốc Cường) | IT |
| agent3@itdesk.local | agent (Phạm Minh Đức) | IT |
| employee1@itdesk.local | employee (Nguyễn Văn An) | Kế toán |
| employee2@itdesk.local | employee (Hoàng Thị Em) | Nhân sự |
| employee3@itdesk.local | employee (Võ Thanh Giang) | Kinh doanh |
| employee4@itdesk.local | employee (Đặng Thu Hà) | Kế toán |
| employee5@itdesk.local | employee (Bùi Quang Huy) | IT |
| employee6@itdesk.local | employee (Lý Mỹ Linh) | Nhân sự |
| employee7@itdesk.local | employee (Ngô Đức Khoa) | Kinh doanh |
| employee8@itdesk.local | employee (Phan Thị Lan) | Kế toán |
| employee9@itdesk.local | employee (Đỗ Hoài Nam) | Kinh doanh |
| employee10@itdesk.local | employee (Trịnh Bảo Ngọc) | Nhân sự |

Dữ liệu seed cố định (không ngẫu nhiên): 4 phòng ban, 6 danh mục, 60 ticket (12 mỗi trạng thái, 15 mỗi mức ưu tiên, 10 mỗi danh mục, rải trong 30 ngày), 6 ticket mật, 178 bình luận (34 nội bộ), 5 tệp đính kèm mẫu, khoảng 180 bản ghi audit.

## 5. Xem log

Hệ thống ghi log JSON (pino) ở hai nơi: stdout của container và file `app.log` trong volume `itdesk_logs`.

```bash
# Log api theo thời gian thực (JSON)
docker compose --env-file backend/.env.baseline logs -f api

# Log truy cập nginx (mỗi request, kèm IP máy khách)
docker compose --env-file backend/.env.baseline logs -f web

# File log trong volume
docker compose --env-file backend/.env.baseline exec api tail -n 50 /var/log/itdesk/app.log

# Chỉ các sự kiện bảo mật (cần jq): đăng nhập sai, khóa tài khoản, truy cập bị cấm...
docker compose --env-file backend/.env.baseline exec -T api cat /var/log/itdesk/app.log | jq -c 'select(.event=="login_failed" or .event=="account_locked" or .event=="forbidden_access")'
```

Mỗi dòng có `request_id` (trùng `X-Request-ID` nginx gắn vào) để đối chiếu log nginx và log api. Giao diện admin cũng có trang **Nhật ký kiểm toán** (`/admin/audit`).

## 6. Sao lưu và khôi phục thủ công

Dữ liệu nằm trong 3 volume đặt tên cố định:

| Volume | Nội dung |
|---|---|
| `itdesk_pgdata` | Dữ liệu PostgreSQL |
| `itdesk_uploads` | Tệp đính kèm |
| `itdesk_logs` | `app.log` |

Các lệnh dưới đây chạy trong Git Bash/WSL/Linux/macOS từ thư mục `itdesk/`. Với Git Bash trên Windows, thêm `export MSYS_NO_PATHCONV=1` trước khi chạy lệnh `docker run`.

```bash
mkdir -p backup

# 1) CSDL: dùng pg_dump (nhất quán, không cần dừng hệ thống)
docker compose --env-file backend/.env.baseline exec -T db pg_dump -U itdesk -d itdesk --format=custom > backup/itdesk.dump

# 2) Tệp đính kèm và log: nén nội dung volume
docker run --rm -v itdesk_uploads:/data -v "$PWD/backup":/backup alpine tar czf /backup/uploads.tgz -C /data .
docker run --rm -v itdesk_logs:/data    -v "$PWD/backup":/backup alpine tar czf /backup/logs.tgz    -C /data .
```

Khôi phục:

```bash
# CSDL: xóa dữ liệu hiện tại rồi nạp lại bản sao lưu
docker compose --env-file backend/.env.baseline exec -T db psql -U itdesk -d itdesk -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
docker compose --env-file backend/.env.baseline exec -T db pg_restore -U itdesk -d itdesk < backup/itdesk.dump

# Tệp đính kèm
docker run --rm -v itdesk_uploads:/data -v "$PWD/backup":/backup alpine sh -c "rm -rf /data/* && tar xzf /backup/uploads.tgz -C /data"
```

Khi diễn tập "xóa dữ liệu rồi khôi phục", đặt `AUTO_SEED=false` trong file env, nếu không api sẽ nạp lại dữ liệu giả khi thấy DB trống (xem mục 8).

Có thể kiểm tra bản sao lưu mà không đụng DB đang chạy: tạo DB tạm (`createdb restore_test`), `pg_restore -d restore_test`, đếm bảng rồi `dropdb restore_test`.

## 7. Script quản trị (docker/scripts, Git Bash hoặc WSL)

Chọn chế độ bằng biến `ENV_FILE` (mặc định `backend/.env.baseline`).

| Lệnh | Việc |
|---|---|
| `docker/scripts/migrate.sh` | Áp dụng migration chưa chạy |
| `docker/scripts/seed.sh [--reset]` | Nạp dữ liệu giả (bỏ qua nếu đã có dữ liệu, không lỗi trùng; `--reset` xóa và nạp lại) |
| `docker/scripts/reset-db.sh [--uploads] [--yes]` | Xóa toàn bộ bảng, migrate lại và seed lại (có hỏi xác nhận) |

Ví dụ: `ENV_FILE=backend/.env.hardened docker/scripts/reset-db.sh`

## 8. Lưu ý và xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Compose báo thiếu `POSTGRES_PASSWORD` hoặc `JWT_SECRET` | Thiếu `--env-file backend/.env.<chế độ>` trong lệnh |
| "Bind for 0.0.0.0:8080 failed" | Cổng 8080 đang bận: tắt chương trình đó hoặc đặt `WEB_PORT=8081` trong file env |
| Đăng nhập báo "thử quá nhiều lần" (429) ở hardened | Chờ 1 phút (rate limit theo IP) |
| Tài khoản bị khóa (423) ở hardened | Đăng nhập admin, trang Người dùng, mở khóa; hoặc `reset-db.sh` |
| Lỗi xác thực DB sau khi đổi `POSTGRES_PASSWORD` | Mật khẩu DB chỉ có hiệu lực khi volume `itdesk_pgdata` được tạo lần đầu; giữ giống nhau giữa hai file env, hoặc `down -v` để tạo lại |
| Bộ đếm đăng nhập sai còn từ chế độ trước | Bộ đếm nằm trong DB, dùng chung hai chế độ; dùng `reset-db.sh` hoặc mở khóa bằng admin |
| Build lần đầu rất chậm | Do tải ảnh nền (node, nginx, postgres); lần sau dùng cache |

- `AUTO_SEED=true` chỉ nạp dữ liệu khi DB chưa có người dùng.
- Khi thêm WAF phía trước: cho WAF giữ cổng 8080, chuyển `web` sang `expose` và đặt `TRUST_PROXY_HOPS=2`; cách truy cập không đổi.
- Biến Compose khác (cổng, `TRUST_PROXY_HOPS`...) xem [.env.example](.env.example).
- Chỉ container `web` publish cổng ra máy host; `api` (4000) và `db` (5432) chỉ trong mạng nội bộ Docker.

## 9. Chạy không dùng Docker (phát triển)

Xem [backend/README.md](backend/README.md) và [frontend/README.md](frontend/README.md): cần PostgreSQL riêng, `npm run migrate && npm run seed && npm start` rồi `npm run dev` ở frontend. Lint/format: `npm run lint` và `npm run format` trong từng thư mục.
