# Kiểm kê tài sản — ITDesk (ID.AM-1, ID.AM-2)

- **Thời điểm kiểm kê:** 15/11/2026, lấy trực tiếp từ hệ thống đang chạy (`docker compose ps`, `docker network ls`, `docker volume ls`, `docker exec ...`) và từ `docker-compose.yml`, `Dockerfile`, `package.json`.
- **Phạm vi:** chỉ các tài sản của dự án ITDesk chạy trong lab trên máy cá nhân. Các container khác trên máy (`robot-postgres`, `emqx`, mạng `doaniot_default`) **không thuộc phạm vi**.
- **Chủ sở hữu:** A = Bạn A (back-end, PostgreSQL, Identify/Recover, vá code); B = Bạn B (front-end, `docker-compose`, WAF/Detect/Respond) — theo phân công ở CLAUDE.md mục 6.
- Không ghi giá trị bí mật; chỉ ghi vị trí tồn tại.

## 1. Phần cứng / hạ tầng

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-01 | Máy chạy lab | Máy tính cá nhân | Máy host của nhóm | Windows 11 Home (10.0.26300) | A/B | Chạy Docker Desktop; chỉ phục vụ lab, không công bố ra Internet |
| A-02 | Docker Engine | Nền tảng container | Docker Desktop (WSL2/VM) | 29.7.2 | B | Tài nguyên cấp cho VM: 2 CPU, ~3,8 GiB RAM |
| A-03 | Mạng Docker `itdesk_default` | Mạng ảo (bridge) | Docker Engine | Subnet 172.19.0.0/16 | B | Mạng nội bộ nối web–api–db; chỉ web ra máy host |

## 2. Phần mềm — container và thành phần nền

| Mã | Tên | Loại | Vị trí | Phiên bản | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-04 | `itdesk-web-1` | Container (Nginx phục vụ React + reverse proxy `/api`) | Image `itdesk-web:lab` (75,7 MB), IP 172.19.0.4 | nginx 1.27.5 trên Alpine 3.21.3 (`nginxinc/nginx-unprivileged:1.27-alpine`) | B | Chạy user `nginx` (uid 101), không phải root; `server_tokens off` |
| A-05 | `itdesk-api-1` | Container (Node.js/Express) | Image `itdesk-api:lab` (369 MB), IP 172.19.0.3 | Node.js v20.20.2, npm 10.8.2, Debian 12 (bookworm-slim) | A | Chạy user `node` (uid 1000); có HEALTHCHECK `/api/health` |
| A-06 | `itdesk-db-1` | Container (PostgreSQL) | Image `postgres:16` (642 MB), IP 172.19.0.2 | PostgreSQL 16.15 trên Debian 13 (trixie) | A | Role ứng dụng `itdesk` là **superuser** trong DB (ghi nhận để xử lý ở GĐ3); `pg_hba`: `host all all all scram-sha-256` |
| A-07 | Bản build front-end | Tệp tĩnh (JS/CSS) | `/usr/share/nginx/html` trong A-04 | React 18.3.1, Vite 5, TypeScript 5 | B | Gọi API bằng đường dẫn tương đối `/api` |
| A-08 | Mã nguồn back-end | Mã nguồn | `backend/src`, `backend/migrations` | `itdesk-backend` 0.1.0 | A | Cùng một mã nguồn cho cả hai chế độ; chế độ chỉ khác file env |
| A-09 | Cấu hình Nginx | Cấu hình | `docker/nginx/default.conf`, `security-headers.conf` | — | B | Điểm vào duy nhất, `client_max_body_size 25m` |

### Thư viện chính

| Mã | Thư viện | Phiên bản cài thực tế | Ràng buộc trong package.json | Môi trường | Chủ sở hữu |
|---|---|---|---|---|---|
| A-10 | express | 4.22.3 | ^4.21.0 | back-end (prod) | A |
| A-11 | jsonwebtoken | 9.0.3 | ^9.0.2 | back-end (prod) | A |
| A-12 | bcrypt | 5.1.1 | ^5.1.1 | back-end (prod) | A |
| A-13 | pg | 8.23.1 | ^8.12.0 | back-end (prod) | A |
| A-14 | multer | 2.5.0 | ^2.5.0 | back-end (prod), xử lý upload | A |
| A-15 | helmet | 7.2.0 | ^7.1.0 | back-end (prod), header bảo mật | A |
| A-16 | cors | 2.8.6 | ^2.8.5 | back-end (prod) | A |
| A-17 | express-rate-limit | 7.5.1 | ^7.4.0 | back-end (prod) | A |
| A-18 | zod | 3.25.76 | ^3.23.8 | back-end + front-end (kiểm tra dữ liệu) | A/B |
| A-19 | pino / pino-http | 9.14.0 / 10.5.0 | ^9.4.0 / ^10.3.0 | back-end (ghi log JSON) | A |
| A-20 | swagger-ui-express | 5.0.1 | ^5.0.1 | back-end (chỉ bật khi `ENABLE_SWAGGER=true`) | A |
| A-21 | dotenv | 16.6.1 | ^16.4.5 | back-end | A |
| A-22 | react / react-dom / react-router-dom | 18.3.1 / 18.3.1 / 6.30.6 | ^18.3.1 / ^6.26.2 | front-end | B |
| A-23 | react-markdown + rehype-sanitize | 10.1.0 / 6.0.0 | ^10.1.0 / ^6.0.0 | front-end (hiển thị nội dung ticket, có lọc HTML) | B |
| A-24 | @tanstack/react-query, react-hook-form, recharts, radix-ui | xem `frontend/package.json` | — | front-end | B |

> Phiên bản front-end lấy từ `frontend/package-lock.json`; kết quả phân tích lỗ hổng xem `scans/npm-audit-frontend.txt`.

## 3. Cổng và dịch vụ

| Mã | Dịch vụ | Cổng | Phạm vi truy cập | Ghi chú |
|---|---|---|---|---|
| A-25 | Nginx (web) | 8080/tcp | **Công khai ra máy host** (`0.0.0.0:8080` và `[::]:8080`) | Điểm vào duy nhất của hệ thống |
| A-26 | Node.js API | 4000/tcp | Chỉ trong mạng Docker (không publish) | Chỉ `web` gọi tới; Nmap từ máy host thấy `closed` |
| A-27 | PostgreSQL | 5432/tcp | Chỉ trong mạng Docker (không publish) | Chỉ `api` gọi tới |
| A-28 | Endpoint `/healthz` (Nginx) | qua 8080 | Công khai | Trả `ok`, không chứa thông tin cấu hình |
| A-29 | Endpoint `/api/health` | qua 8080 | Công khai | Trả trạng thái app/DB và `uptime` |
| A-30 | Swagger UI `/api/docs` | qua 8080 | Chỉ khi `ENABLE_SWAGGER=true` (baseline) | Cần đối chiếu ở `manual-checks.md` |

## 4. Volume và dữ liệu

| Mã | Tên | Loại | Vị trí / mount | Kích thước đo được | Chủ sở hữu | Ghi chú |
|---|---|---|---|---|---|---|
| A-31 | `itdesk_pgdata` | Docker volume | `/var/lib/postgresql/data` (db) | ~48 MB | A | CSDL: 9 bảng (users, departments, categories, tickets, comments, attachments, audit_logs, password_reset_tokens, schema_migrations) |
| A-32 | `itdesk_uploads` | Docker volume | `/app/uploads` (api) | ~36 KB, 6 tệp đính kèm | A | Tên tệp trên đĩa là UUID (tệp seed đặt tên `seed-N.*`) |
| A-33 | `itdesk_logs` | Docker volume | `/var/log/itdesk/app.log` (api) | ~308 KB | A | Log ứng dụng dạng JSON (pino); đầu vào cho giai đoạn Detect |
| A-34 | Log truy cập Nginx | Log container | stdout/stderr của `itdesk-web-1` | — | B | Xem bằng `docker logs`; chưa lưu volume |
| A-35 | Dữ liệu giả (seed) | Dữ liệu | Trong A-31 | 14 người dùng, 4 phòng ban, 62 ticket (6 ticket mật), 179 bình luận, 6 đính kèm, 262 bản ghi audit | A | Toàn bộ là dữ liệu giả; số liệu đo ở trạng thái baseline sau các lần kiểm tra |

## 5. Tài khoản, vai trò và bí mật

| Mã | Tên | Loại | Vị trí | Số lượng / ghi chú | Chủ sở hữu |
|---|---|---|---|---|---|
| A-36 | Vai trò `admin` | Tài khoản ứng dụng | Bảng `users` | 1 tài khoản (`admin@itdesk.local`) | A |
| A-37 | Vai trò `agent` | Tài khoản ứng dụng | Bảng `users` | 3 tài khoản (kỹ thuật viên) | A |
| A-38 | Vai trò `employee` | Tài khoản ứng dụng | Bảng `users` | 10 tài khoản (nhân viên) | A |
| A-39 | Mật khẩu người dùng | Dữ liệu xác thực | Cột `users.password_hash` | Băm bcrypt (tiền tố `$2b$`) | A |
| A-40 | Khóa ký JWT (`JWT_SECRET`) | Bí mật | Tệp env của chế độ (`backend/.env.baseline`, `backend/.env.hardened`) → biến môi trường container `api` | Giá trị **không** ghi trong tài liệu | A |
| A-41 | Mật khẩu DB (`POSTGRES_PASSWORD`) | Bí mật | Tệp env của chế độ → biến môi trường container `db` và `api` (trong `DATABASE_URL`) | Không ghi giá trị; chỉ có tác dụng ở lần khởi tạo volume đầu tiên | A |
| A-42 | Mật khẩu seed (`SEED_PASSWORD`) | Bí mật (lab) | Tệp env của chế độ | Dùng chung cho tài khoản demo giả | A |
| A-43 | Tệp env theo chế độ | Cấu hình | `backend/.env.baseline`, `backend/.env.hardened`, `backend/.env.example` | Khác nhau về CORS, rate limit, ngưỡng khóa, thời hạn JWT, lỗi chi tiết, Swagger, header, upload | A |

> Lưu ý: trên máy hiện tại các tệp env nằm ở `backend/.env.*` (không có dấu chấm đầu), trong khi README/compose ghi `backend/.env.*`. Đây là điểm cần nhóm thống nhất; xem phần giả định trong báo cáo cuối giai đoạn.

## 6. Đối chiếu với `docker-compose.yml`

| Thành phần trong compose | Có trong kiểm kê | Mã |
|---|---|---|
| service `db` | ✔ | A-06, A-27 |
| service `api` | ✔ | A-05, A-26 |
| service `web` | ✔ | A-04, A-25 |
| volume `pgdata`, `uploads`, `logs` | ✔ | A-31, A-32, A-33 |
| mạng mặc định `itdesk_default` | ✔ | A-03 |
