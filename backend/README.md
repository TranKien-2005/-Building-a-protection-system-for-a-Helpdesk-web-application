# ITDesk — Back-end

API Node.js 20 + Express + PostgreSQL 16 cho hệ thống Helpdesk nội bộ. Hợp đồng API: [../docs/api-contract.md](../docs/api-contract.md).
**Chỉ chạy trong lab, dữ liệu hoàn toàn giả.**

## Chạy nhanh

```bash
# 1. PostgreSQL (ví dụ bằng Docker)
docker run -d --name itdesk-pg -e POSTGRES_USER=itdesk -e POSTGRES_PASSWORD=itdesk_dev \
  -e POSTGRES_DB=itdesk -p 5432:5432 postgres:16-alpine

# 2. Cài và cấu hình
npm install
cp .env.baseline .env        # hoặc .env.hardened, xem mục "Hai bộ cấu hình"

# 3. Tạo bảng, nạp dữ liệu giả, chạy
npm run migrate && npm run seed && npm start
```

Tài khoản seed (mật khẩu = `SEED_PASSWORD` trong file .env): `admin@itdesk.local`,
`agent1..3@itdesk.local` (cả 3 thuộc IT), `employee1..10@itdesk.local` (nhân viên). Bảng đầy đủ ở [README gốc](../README.md).
Nạp lại từ đầu: `npm run seed -- --reset`.

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm start` | Chạy API với file `.env` |
| `npm run start:baseline` / `start:hardened` | Chạy thẳng với `.env.baseline` / `.env.hardened` |
| `npm run migrate` | Áp dụng các file `migrations/*.sql` chưa chạy |
| `npm run seed [-- --reset]` | Nạp dữ liệu giả |
| `npm test` | Jest + Supertest (cần DB `itdesk_test`, cấu hình ở `.env.test`) |
| `npm run lint` / `npm run format` | ESLint / Prettier |

Chạy test lần đầu cần tạo DB: `docker exec itdesk-pg psql -U itdesk -c "CREATE DATABASE itdesk_test"`.

## Hai bộ cấu hình (cùng một mã nguồn)

Chọn bằng cách sao chép thành `.env`, hoặc đặt `ENV_FILE=.env.hardened` (biến môi trường đã đặt sẵn luôn thắng file).

| Biến | `.env.baseline` (mốc "trước") | `.env.hardened` (sau khi bảo vệ) |
|---|---|---|
| `RATE_LIMIT_ENABLED` | false | true (120/phút, `/auth/*` 10/phút) |
| `LOGIN_MAX_ATTEMPTS` | 1000 (gần như không khóa) | 5, khóa 15 phút |
| `PASSWORD_MIN_LENGTH` / `PASSWORD_REQUIRE_COMPLEXITY` | 6 / false | 10 / true |
| `VERBOSE_ERRORS` | true (lộ message và stack khi lỗi 500) | false |
| `CORS_ORIGINS` | `*` | `http://localhost:5173` |
| `JWT_EXPIRES_IN` | 30d | 30m |
| `ENABLE_SWAGGER` | true (`/api/docs`) | false |
| `SECURITY_HEADERS` | minimal (còn `X-Powered-By`) | full (helmet, CSP `default-src 'none'`, HSTS) |
| `MAX_UPLOAD_MB` | 20 | 5 |

Các biến khác (chung): `PORT`, `DATABASE_URL`, `JWT_SECRET` (≥ 32 ký tự), `UPLOAD_DIR`,
`ALLOWED_UPLOAD_TYPES`, `TRUST_PROXY` (đặt `1` khi chạy sau Nginx/WAF để lấy đúng IP), `LOG_FILE`, `LOG_LEVEL`,
`BCRYPT_ROUNDS`, `SEED_PASSWORD`. Mọi biến được đọc ở một nơi: [src/config/index.js](src/config/index.js).

Lưu ý:
- Giá trị chứa `#` phải đặt trong dấu nháy (`SEED_PASSWORD="Lab#..."`), nếu không dotenv cắt từ ký tự `#`.
- Bộ đếm đăng nhập sai nằm trong DB. Khi đổi từ baseline sang hardened trên cùng một DB, tài khoản đã sai nhiều lần sẽ bị khóa ngay; chạy `npm run seed -- --reset` để về trạng thái sạch.
- Điểm yếu để đánh giá ở đồ án nằm ở **cấu hình** (bảng trên) và ở các lớp bảo vệ bên ngoài (WAF, giám sát). Mã nguồn dùng chung đã luôn tham số hóa SQL, kiểm tra quyền và kiểm tra tệp tải lên.

## Log và giám sát

- Pino ghi JSON ra stdout và ra `LOG_FILE` (mặc định `/var/log/itdesk/app.log`; đặt `-` để tắt ghi file; nếu không tạo được thư mục thì chỉ ghi stdout và cảnh báo).
- Mỗi request một dòng `event: "http_request"` với `time, request_id, user_id, ip, method, path, status, duration_ms`. Header `X-Request-ID` trả về cho client.
- Sự kiện bảo mật vừa ghi bảng `audit_logs` vừa ghi log với `event` trùng tên hành động: `login_success`, `login_failed`, `account_locked`, `password_changed`, `role_changed`, `user_created`, `ticket_created`, `ticket_status_changed`, `confidential_ticket_viewed`, `forbidden_access`, `attachment_uploaded`, `attachment_downloaded` (và một số sự kiện phụ, xem api-contract mục audit-logs).
- Log không chứa mật khẩu, token hay header `Authorization`. Email đặt lại mật khẩu là giả: link được ghi vào log với `event: "mail_mock"`.

## Cấu trúc

```
src/config       cấu hình tập trung từ biến môi trường
src/db           pool, migrate, seed
src/routes       định tuyến + validate (zod) + quyền theo vai trò
src/controllers  lớp mỏng gọi service
src/services     nghiệp vụ; kiểm tra phạm vi ticket ở ticketService.scopeSql
src/middlewares  authenticate, authorize, validate, requestLogger, rate limit, errorHandler
migrations       *.sql theo thứ tự tên
tests            Jest + Supertest
```
