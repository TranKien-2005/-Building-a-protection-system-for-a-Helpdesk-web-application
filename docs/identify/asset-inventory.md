# Kiểm kê tài sản ITDesk (ID.AM-1, ID.AM-2, ID.AM-3, ID.AM-4)

| | |
|---|---|
| Ngày thu thập | 15/11/2026 |
| Phạm vi | Các container, mạng, volume của dự án `itdesk` (Docker Compose) trên máy lab của nhóm |
| Chế độ đang chạy lúc thu thập | `hardened` (`--env-file backend/.env.hardened`) |
| Nguồn số liệu | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `package.json`/`npm ls`, `docker compose ps`, `docker network ls`/`inspect`, `docker volume ls`/`inspect`, `docker system df -v`, lệnh đọc phiên bản trong từng container |
| Chủ sở hữu | **A**: back-end, PostgreSQL, Identify, Recover. **B**: front-end, Docker Compose, WAF, Detect, Respond (theo phân công trong `CLAUDE.md`) |

Tài liệu chỉ ghi **vị trí** của bí mật, không ghi giá trị.

## 1. Phần cứng và hạ tầng

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-01 | Máy chạy lab | Máy tính cá nhân (host) | Máy của nhóm, mạng nội bộ gia đình/phòng lab | Intel Core i5-7200U 2.50 GHz, 4 luồng, RAM 7,9 GB; Windows 10 Pro 10.0.19045 | B | Điểm vào duy nhất từ ngoài là cổng 8080 của máy này. Không triển khai ra Internet |
| A-02 | Docker Desktop (WSL 2) | Nền tảng ảo hóa container | A-01 | Docker Engine 29.7.2 (API 1.55), Docker Compose v5.5.1, WSL 3.0.1.0, kernel 6.18.40.1-microsoft-standard-WSL2 | B | VM Linux được cấp 4 CPU, 3,76 GB RAM; storage driver `overlayfs`, thư mục dữ liệu `/var/lib/docker` trong VM |
| A-03 | Mạng `itdesk_default` | Mạng Docker bridge | A-02 | Subnet 172.18.0.0/16, gateway 172.18.0.1 | B | Do Compose tạo; nối 3 container của dự án. Các mạng mặc định `bridge`, `host`, `none` không được dự án dùng |

## 2. Phần mềm

### 2.1 Container và ảnh

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-04 | `itdesk-web-1` (service `web`) | Container: nginx phục vụ React build + reverse proxy `/api` | A-03, IP 172.18.0.4 | Ảnh `itdesk-web:lab` dựng từ `nginxinc/nginx-unprivileged:1.27-alpine`; nginx 1.27.5 | B | Chạy uid 101 (`nginx`, không root); `restart: unless-stopped`; healthcheck `wget /healthz`. Container đang chạy ảnh `sha256:353075b2…`, khác ảnh mà tag `itdesk-web:lab` hiện trỏ tới (`sha256:b9695afa…`, dựng 14/11 06:40) |
| A-05 | `itdesk-api-1` (service `api`) | Container: API Node.js/Express | A-03, IP 172.18.0.3 | Ảnh `itdesk-api:lab` (`sha256:63a6df21…`, dựng 14/11 09:37, 369 MB) từ `node:20-bookworm-slim` | A | Chạy user `node` (uid 1000); không privileged, không thêm capability, root filesystem ghi được; `restart: unless-stopped`; healthcheck gọi `/api/health`; entrypoint tự migrate và seed khi DB trống |
| A-06 | `itdesk-db-1` (service `db`) | Container: cơ sở dữ liệu | A-03, IP 172.18.0.2 | Ảnh `postgres:16` (`sha256:63e83b5a…`, 667 MB); PostgreSQL 16.16 | A | Tiến trình `postgres` chạy uid 999; entrypoint của ảnh khởi động bằng root rồi hạ quyền; healthcheck `pg_isready` |

### 2.2 Hệ điều hành nền và runtime

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-07 | Alpine Linux | Hệ điều hành nền của ảnh | A-04 | Alpine Linux v3.21 | B | Ảnh nhỏ (khoảng 76 MB) |
| A-08 | Debian GNU/Linux 12 (bookworm) | Hệ điều hành nền của ảnh | A-05 | Debian 12 | A | Biến thể `slim` |
| A-09 | Debian GNU/Linux 13 (trixie) | Hệ điều hành nền của ảnh | A-06 | Debian 13 | A | Theo ảnh chính thức `postgres:16` |
| A-10 | nginx | Web server / reverse proxy | A-04 | 1.27.5 | B | `server_tokens off`; cấu hình [docker/nginx/default.conf](../../docker/nginx/default.conf) |
| A-11 | Node.js | Runtime | A-05 | 20.20.2 (npm 10.8.2) | A | `NODE_ENV` theo file env |
| A-12 | PostgreSQL | DBMS | A-06 | 16.16 (Debian 16.16-1.pgdg13+1) | A | `listen_addresses='*'` (trong mạng Docker), `ssl=off`, `password_encryption=scram-sha-256`; DB `itdesk` khoảng 8,9 MB |

### 2.3 Thư viện back-end (chạy trong A-05, `npm ls --omit=dev` trong container)

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-13 | express | Web framework | A-05 | 4.22.3 | A | |
| A-14 | pg | Driver PostgreSQL | A-05 | 8.23.1 | A | |
| A-15 | jsonwebtoken | Ký/kiểm JWT | A-05 | 9.0.3 | A | HS256, chỉ chấp nhận thuật toán HS256 khi verify |
| A-16 | bcrypt | Băm mật khẩu | A-05 | 5.1.1 | A | Kéo theo `@mapbox/node-pre-gyp`, `tar` (xem `npm audit`) |
| A-17 | zod | Kiểm tra dữ liệu vào | A-05 | 3.25.76 | A | Có cảnh báo `npm audit` mức cao |
| A-18 | multer | Nhận tệp upload | A-05 | 2.5.0 | A | |
| A-19 | helmet | Security headers | A-05 | 7.2.0 | A | Chỉ bật khi `SECURITY_HEADERS=full` |
| A-20 | express-rate-limit | Giới hạn tần suất | A-05 | 7.5.1 | A | Chỉ bật khi `RATE_LIMIT_ENABLED=true` |
| A-21 | cors | CORS | A-05 | 2.8.6 | A | |
| A-22 | pino, pino-http | Ghi log JSON | A-05 | 9.14.0, 10.5.0 | A | Ghi stdout và `/var/log/itdesk/app.log` |
| A-23 | swagger-ui-express | Tài liệu API | A-05 | 5.0.1 | A | Chỉ bật khi `ENABLE_SWAGGER=true` |
| A-24 | dotenv | Đọc file env | A-05 | 16.6.1 | A | Trong container, cấu hình đến từ biến môi trường Compose |
| A-25 | Thư viện kiểm thử (dev) | jest, supertest, eslint, prettier | Máy phát triển (không có trong ảnh) | jest 29.7.0, supertest 7.3.2, eslint 9.39.5, prettier 3.10.1 | A | Ảnh production cài `npm ci --omit=dev` |

### 2.4 Thư viện front-end (đóng gói vào bản build trong A-04)

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-26 | react, react-dom | UI framework | Bản build JS trong A-04, chạy ở trình duyệt | 18.3.1 | B | |
| A-27 | react-router-dom | Định tuyến | như trên | 6.30.6 | B | Có cảnh báo `npm audit` (open redirect) |
| A-28 | @tanstack/react-query | Gọi API, cache | như trên | 5.107.1 | B | |
| A-29 | react-hook-form, @hookform/resolvers, zod | Form và kiểm tra dữ liệu | như trên | 7.92.0, 3.10.0, 3.25.76 | B | |
| A-30 | react-markdown, rehype-sanitize | Hiển thị Markdown đã lọc | như trên | 10.1.0, 6.0.0 | B | Không dùng `dangerouslySetInnerHTML`; không cho thẻ `img` |
| A-31 | recharts | Biểu đồ | như trên | 2.15.4 | B | |
| A-32 | @radix-ui (dialog, dropdown-menu, slot), sonner, lucide-react | Thành phần giao diện | như trên | 1.3.1 / 2.2.1 / 1.5.0, 2.0.8, 0.446.0 | B | |
| A-33 | Công cụ build (dev) | vite, typescript, tailwindcss, eslint, typescript-eslint | Máy phát triển, giai đoạn build của Dockerfile | vite 5.4.21, typescript 5.9.3, tailwindcss 3.4.19, eslint 9.39.5, typescript-eslint 8.72.2 | B | Không có trong ảnh chạy (multi-stage) |

### 2.5 Mã nguồn và tệp cấu hình

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-34 | Mã nguồn ITDesk | Kho Git | `d:\An Ninh Mang\itdesk` trên A-01 | nhánh `main` | A + B | Gồm `backend/`, `frontend/`, `docker/`, `docs/` |
| A-35 | `docker-compose.yml`, Dockerfile, cấu hình nginx | Cấu hình hạ tầng | A-34 | | B | |
| A-36 | `backend/.env.baseline`, `backend/.env.hardened` | Cấu hình ứng dụng theo chế độ (có chứa bí mật) | A-34, **bị `.gitignore` loại khỏi Git** | | A | Chỉ tồn tại trên máy lab; ai clone repo sẽ không có hai file này |
| A-37 | `backend/migrations/001_init.sql` | Lược đồ CSDL | A-34 | 1 migration | A | |

## 3. Cổng và dịch vụ

Đo bằng `docker compose ps` và bảng socket đang lắng nghe trong từng container.

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-38 | `0.0.0.0:8080` → `web:8080` (IPv4 và `[::]:8080`) | Cổng **công khai ra máy host**, HTTP | A-01 → A-04 | nginx 1.27.5 | B | Điểm vào duy nhất của hệ thống. Bind mọi giao diện mạng của máy host, nên máy khác cùng mạng LAN cũng truy cập được. Chỉ HTTP, chưa có TLS |
| A-39 | `api:4000` | Cổng **chỉ nội bộ** mạng Docker, HTTP | A-05 | Express 4.22.3 | A | Không publish ra host; chỉ `web` gọi tới. Lắng nghe trên mọi địa chỉ trong container |
| A-40 | `db:5432` | Cổng **chỉ nội bộ** mạng Docker, giao thức PostgreSQL | A-06 | PostgreSQL 16.16 | A | Không publish ra host; không bật SSL |
| A-41 | Các đường dẫn HTTP chính qua 8080 | Dịch vụ ứng dụng | A-04/A-05 | | A + B | `/` (SPA), `/healthz`, `/api/health`, `/api/auth/*`, `/api/tickets/*`, `/api/attachments/:id/download`, `/api/dashboard/summary`, `/api/admin/*`, `/api/docs` (chỉ khi bật Swagger). Danh sách đầy đủ: [api-contract.md](../api-contract.md) |

Ngoài phạm vi dự án nhưng có trên cùng máy (chỉ ghi nhận, không kiểm thử):

| Container | Ghi chú |
|---|---|
| `itdesk-pg` (`postgres:16-alpine`, publish `0.0.0.0:5432`) | Container phát triển dùng để chạy test back-end; **không thuộc** `docker-compose.yml`. Đang chạy và mở cổng 5432 ra mọi giao diện mạng của máy host, cần tắt trước khi quét (ID.RA) |
| Container khác không thuộc dự án (đang dừng) | Không liên quan, không quét |

## 4. Volume và dữ liệu

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-42 | `itdesk_pgdata` | Docker volume (driver `local`) | Gắn vào A-06 tại `/var/lib/postgresql/data`; trên VM: `/var/lib/docker/volumes/itdesk_pgdata/_data` | Tạo 14/11/2026 09:37; 66,5 MB | A | 9 bảng: `users` (16), `tickets` (62, trong đó 6 mật), `comments` (180, 35 nội bộ), `attachments` (6), `audit_logs` (234), `password_reset_tokens` (1), `departments` (5), `categories` (7), `schema_migrations`. Số liệu gồm cả bản ghi tạo ra trong lần kiểm thử 14/11 |
| A-43 | `itdesk_uploads` | Docker volume | Gắn vào A-05 tại `/app/uploads` | 12,2 kB | A | Tệp đính kèm, tên lưu ngẫu nhiên (UUID) hoặc `seed-*`; chủ sở hữu `node` |
| A-44 | `itdesk_logs` | Docker volume | Gắn vào A-05 tại `/var/log/itdesk` | 172 kB | B | `app.log` dạng JSON (pino), không có xoay vòng log |
| A-45 | Log stdout của container | Log Docker (json-file) | A-02 | | B | `docker compose logs web|api|db`; nginx ghi access log có IP máy khách |

## 5. Tài khoản, vai trò và bí mật

### 5.1 Tài khoản ứng dụng

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-46 | Vai trò `admin` | Tài khoản ứng dụng | Bảng `users` (A-42) | 1 tài khoản (`admin@itdesk.local`) | A | Toàn quyền, kể cả ticket mật và trang quản trị |
| A-47 | Vai trò `agent` | Tài khoản ứng dụng | Bảng `users` | 4 tài khoản (3 seed + 1 tạo lúc kiểm thử) | A | Xử lý ticket trong phạm vi |
| A-48 | Vai trò `employee` | Tài khoản ứng dụng | Bảng `users` | 11 tài khoản (10 seed + 1 tạo lúc kiểm thử) | A | Chỉ ticket của mình |
| A-49 | Mật khẩu demo chung của tài khoản seed | Thông tin xác thực dùng chung | Biến `SEED_PASSWORD` trong A-36 và trong README | | A | Mọi tài khoản seed dùng chung một mật khẩu; chỉ phục vụ lab |

### 5.2 Tài khoản hệ thống và bí mật cấu hình (không ghi giá trị)

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-50 | Role PostgreSQL `itdesk` | Tài khoản CSDL | A-06 | | A | Là role duy nhất ngoài role hệ thống; **có quyền superuser, CREATEROLE, CREATEDB**. API dùng chính role này cho cả migrate và truy vấn thường |
| A-51 | `POSTGRES_PASSWORD` | Bí mật | A-36 (cả hai file, phải giống nhau); truyền vào A-06 qua biến môi trường và vào A-05 trong `DATABASE_URL` | | A | Xem được bằng `docker inspect` trên máy host |
| A-52 | `JWT_SECRET` | Bí mật ký token | A-36 (mỗi chế độ một giá trị); biến môi trường của A-05 | | A | Giá trị trong file hardened còn là chuỗi giữ chỗ cần thay |
| A-53 | `SEED_PASSWORD` | Bí mật | A-36; biến môi trường của A-05 | | A | Xem A-49 |
| A-54 | Token đặt lại mật khẩu | Bí mật tạm thời | Bảng `password_reset_tokens` (chỉ lưu băm SHA-256); liên kết gốc ghi vào log `mail_mock` | | A | Hạn 30 phút, dùng một lần |
| A-55 | User hệ điều hành trong container | Tài khoản hệ thống | `nginx` (101) trong A-04, `node` (1000) trong A-05, `postgres` (999) trong A-06 | | B (A-04), A (A-05, A-06) | Không container nào chạy tiến trình chính bằng root |

## 6. Luồng dữ liệu (ID.AM-3)

| Từ | Đến | Giao thức | Dữ liệu |
|---|---|---|---|
| Trình duyệt | A-04 `:8080` | HTTP (chưa TLS) | Email, mật khẩu khi đăng nhập; JWT trong header `Authorization`; nội dung ticket, tệp đính kèm |
| A-04 | A-05 `:4000` | HTTP trong mạng Docker | Như trên, thêm `X-Forwarded-For`, `X-Request-ID` |
| A-05 | A-06 `:5432` | PostgreSQL, không SSL | Truy vấn tham số hóa, băm mật khẩu, dữ liệu ticket |
| A-05 | A-43, A-44 | Ghi tệp | Tệp đính kèm; log JSON |

Sơ đồ kiến trúc và sơ đồ ER: [../architecture.md](../architecture.md).
