# Kiến trúc ITDesk

Tài liệu mô tả hệ thống ITDesk ở trạng thái hiện tại (Giai đoạn 1), dùng làm đầu vào cho chương Identify (kiểm kê tài sản) và chương kiến trúc của báo cáo. **Chỉ chạy trong lab, dữ liệu hoàn toàn giả.**

Ánh xạ NIST CSF 1.1: ID.AM-1 (thiết bị/dịch vụ vật lý), ID.AM-2 (phần mềm), ID.AM-3 (luồng dữ liệu), ID.AM-5 (phân loại theo mức quan trọng), ID.RA-1 (lỗ hổng tài sản).

## 1. Sơ đồ kiến trúc

```mermaid
flowchart LR
    U["Trình duyệt<br/>(người dùng / máy kiểm thử)"]
    subgraph HOST["Máy host (Docker, mạng itdesk_default)"]
        direction LR
        WEB["web<br/>nginx-unprivileged 1.27<br/>cổng 8080 (duy nhất ra ngoài)<br/>React build + reverse proxy"]
        API["api<br/>Node.js 20 + Express 4<br/>cổng 4000 (nội bộ)"]
        DB[("db<br/>PostgreSQL 16<br/>cổng 5432 (nội bộ)")]
        V1[("volume<br/>itdesk_pgdata")]
        V2[("volume<br/>itdesk_uploads")]
        V3[("volume<br/>itdesk_logs")]
    end
    U -- "HTTP :8080" --> WEB
    WEB -- "/api/* (X-Forwarded-For, X-Request-ID)" --> API
    API -- "SQL (pg, tham số hóa)" --> DB
    DB --- V1
    API -- "tệp đính kèm" --- V2
    API -- "app.log (JSON)" --- V3
```

Vị trí dự kiến của các lớp bảo vệ sau này (không thay đổi cách truy cập, vẫn là `http://localhost:8080`):

```mermaid
flowchart LR
    U["Máy kiểm thử"] --> WAF["WAF<br/>Nginx + ModSecurity + CRS<br/>(Protect, giai đoạn 3a)<br/>giữ cổng 8080"]
    WAF --> WEB["web :8080<br/>(chuyển sang expose)"]
    WEB --> API["api :4000"]
    API --> DB[("db :5432")]
    WAF -. "audit log" .-> SIEM["Giám sát + Telegram<br/>(Detect)"]
    API -. "app.log" .-> SIEM
    SIEM -. "Fail2ban" .-> WAF
    DB -. "pg_dump định kỳ" .-> BK[("Sao lưu<br/>(Recover)")]
```

Khi chèn WAF: đặt `TRUST_PROXY_HOPS=2` để api vẫn đọc đúng IP máy khách từ `X-Forwarded-For`.

### Luồng xử lý một yêu cầu

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant N as web (nginx)
    participant A as api (Express)
    participant D as db (PostgreSQL)
    B->>N: POST /api/auth/login
    N->>A: proxy + X-Request-ID + X-Forwarded-For
    A->>A: rate limit, kiểm tra dữ liệu (zod)
    A->>D: SELECT user (tham số hóa)
    A->>D: INSERT audit_logs (login_success / login_failed)
    A-->>N: 200 {token JWT}
    N-->>B: 200
    B->>N: GET /api/tickets (Bearer JWT)
    N->>A: proxy
    A->>A: xác thực JWT, RBAC, phạm vi ticket theo vai trò
    A->>D: SELECT tickets (scopeSql)
    A-->>B: 200 danh sách
```

## 2. Danh sách tài sản (ID.AM)

### 2.1 Container và dịch vụ

| Mã | Tài sản | Ảnh / phiên bản | Cổng | Truy cập từ ngoài | Chạy bằng user | Vai trò |
|---|---|---|---|---|---|---|
| A1 | `itdesk-web-1` | `nginxinc/nginx-unprivileged:1.27-alpine` (ảnh `itdesk-web:lab`) | 8080 | **Có** (`0.0.0.0:8080`) | `nginx` (không root) | Phục vụ bản build React, reverse proxy `/api` |
| A2 | `itdesk-api-1` | `node:20-bookworm-slim` (ảnh `itdesk-api:lab`) | 4000 | Không (chỉ mạng nội bộ) | `node` (không root) | API nghiệp vụ, xác thực, ghi log |
| A3 | `itdesk-db-1` | `postgres:16` | 5432 | Không (chỉ mạng nội bộ) | `postgres` | Cơ sở dữ liệu |
| A4 | Mạng `itdesk_default` | bridge | - | - | - | Mạng nội bộ giữa 3 container |

> Container dev `itdesk-pg` (cổng 5432 trên host) chỉ phục vụ chạy test backend ngoài Docker, **không thuộc hệ thống chạy**, cần tắt khi đo quét cổng.

### 2.2 Volume

| Mã | Volume | Gắn vào | Loại dữ liệu | Mức nhạy cảm | Mức quan trọng | Sao lưu |
|---|---|---|---|---|---|---|
| V1 | `itdesk_pgdata` | db `/var/lib/postgresql/data` | Người dùng, băm mật khẩu, ticket (có ticket mật), bình luận, audit log | **Cao** | **Cao** | `pg_dump` (mục 5 của README) |
| V2 | `itdesk_uploads` | api `/app/uploads` | Tệp đính kèm (ảnh, PDF, TXT) | Trung bình đến cao (có thể chứa dữ liệu nội bộ) | Trung bình | `tar` volume |
| V3 | `itdesk_logs` | api `/var/log/itdesk` | `app.log` JSON: IP, email, sự kiện bảo mật | Trung bình (có thông tin cá nhân, bằng chứng điều tra) | Cao cho Detect/Respond | `tar` volume |

### 2.3 Phần mềm và thư viện chính

| Thành phần | Công nghệ | Ghi chú |
|---|---|---|
| Front-end | React 18, Vite, TypeScript, Tailwind 3, TanStack Query, react-hook-form + zod, Recharts, react-markdown + rehype-sanitize | Token JWT lưu `sessionStorage`; không dùng `dangerouslySetInnerHTML` |
| Back-end | Node.js 20, Express 4, pg, zod, bcrypt, jsonwebtoken (HS256), multer 2, pino, helmet, express-rate-limit, swagger-ui-express | Cấu hình hoàn toàn qua biến môi trường |
| Kiểm thử | Jest + Supertest (46 test) | Dùng DB riêng `itdesk_test` |

Kết quả `npm audit` ghi ở [docs/quality-report.md](quality-report.md).

### 2.4 Cấu hình khác nhau giữa hai chế độ (cùng mã nguồn)

| Cấu hình | Baseline (`.env.baseline`) | Hardened (`.env.hardened`) |
|---|---|---|
| Thời hạn JWT | 30 ngày | 30 phút |
| Rate limit | Tắt | Bật (đăng nhập tối đa 10 lần/phút/IP, `AUTH_RATE_LIMIT_MAX`) |
| Khóa tài khoản | 1000 lần sai | 5 lần sai |
| Thông tin lỗi chi tiết (`VERBOSE_ERRORS`) | Bật | Tắt |
| Swagger `/api/docs` | Bật | Tắt |
| Security headers | `minimal` | `full` (CSP, HSTS, ...) |
| Giới hạn upload | 20 MB | 5 MB |
| Chính sách mật khẩu | Tối thiểu 6 ký tự, không yêu cầu độ phức tạp | Tối thiểu 10 ký tự, có chữ hoa/thường/số/ký tự đặc biệt |
| CORS (`CORS_ORIGINS`) | `*` | Chỉ `http://localhost:5173` |
| `NODE_ENV` | development | production |

## 3. Dữ liệu và phân loại

| Dữ liệu | Bảng | Mức nhạy cảm | Ghi chú |
|---|---|---|---|
| Băm mật khẩu bcrypt | `users.password_hash` | Rất cao | Không bao giờ trả ra API |
| Email, họ tên, phòng ban | `users` | Trung bình | Dữ liệu giả |
| Ticket mật (`is_confidential`) | `tickets` | Cao | Chỉ người tạo, agent được giao, admin |
| Ticket thường, bình luận | `tickets`, `comments` | Thấp đến trung bình | Bình luận nội bộ chỉ agent/admin |
| Token đặt lại mật khẩu | `password_reset_tokens` | Cao | Lưu băm SHA-256, hạn 30 phút |
| Audit log | `audit_logs` | Trung bình | Chứng cứ cho Detect/Respond |
| Tệp đính kèm | `attachments` + volume uploads | Trung bình đến cao | Kiểm tra MIME và nội dung, tên lưu ngẫu nhiên |

## 4. Sơ đồ dữ liệu (ER)

```mermaid
erDiagram
    departments ||--o{ users : "thuộc"
    departments ||--o{ tickets : "của phòng"
    categories ||--o{ tickets : "phân loại"
    users ||--o{ tickets : "tạo (requester)"
    users |o--o{ tickets : "được giao (assignee)"
    tickets ||--o{ comments : "có"
    users ||--o{ comments : "viết"
    tickets ||--o{ attachments : "đính kèm"
    users ||--o{ attachments : "tải lên"
    users |o--o{ audit_logs : "thực hiện"
    users ||--o{ password_reset_tokens : "yêu cầu"

    departments {
        int id PK
        varchar name UK
    }
    categories {
        int id PK
        varchar name UK
        bool is_active
    }
    users {
        int id PK
        varchar email UK
        varchar full_name
        text password_hash
        enum role "employee|agent|admin"
        int department_id FK
        bool is_active
        timestamptz locked_until
        int failed_login_count
        timestamptz last_login_at
        timestamptz created_at
    }
    tickets {
        uuid id PK
        varchar code UK "TCK-0001"
        varchar title
        text description "markdown"
        enum status "open|in_progress|waiting|resolved|closed"
        enum priority "low|medium|high|urgent"
        int category_id FK
        int requester_id FK
        int assignee_id FK
        int department_id FK
        bool is_confidential
        timestamptz sla_due_at
        timestamptz created_at
        timestamptz updated_at
        timestamptz resolved_at
    }
    comments {
        int id PK
        uuid ticket_id FK
        int author_id FK
        text body
        bool is_internal
        timestamptz created_at
    }
    attachments {
        int id PK
        uuid ticket_id FK
        int uploader_id FK
        varchar original_name
        varchar stored_name UK
        varchar mime_type
        int size_bytes
        timestamptz created_at
    }
    audit_logs {
        bigint id PK
        int actor_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        varchar ip
        text user_agent
        jsonb metadata
        timestamptz created_at
    }
    password_reset_tokens {
        int id PK
        int user_id FK
        char token_hash UK "SHA-256"
        timestamptz expires_at
        timestamptz used_at
    }
```

Lược đồ gốc: [backend/migrations/001_init.sql](../backend/migrations/001_init.sql). `audit_logs.actor_id` đặt `ON DELETE SET NULL`; các khóa ngoại còn lại ràng buộc chặt.

## 5. Phân quyền theo vai trò

| Vai trò | Phạm vi ticket |
|---|---|
| employee | Chỉ ticket mình tạo |
| agent | Ticket cùng phòng ban, ticket chưa giao, ticket được giao cho mình; ticket mật chỉ khi được giao |
| admin | Toàn bộ, kể cả ticket mật (mỗi lần xem ghi audit `confidential_ticket_viewed`) |

Chi tiết từng endpoint: [docs/api-contract.md](api-contract.md).

## 6. Ranh giới tin cậy và điểm cần đánh giá

| Ranh giới | Điểm cần kiểm tra ở giai đoạn Identify |
|---|---|
| Internet/máy kiểm thử → web:8080 | Header bảo mật, TLS (hiện chỉ HTTP trong lab), thông tin phiên bản |
| web → api | Tin cậy `X-Forwarded-For` (`TRUST_PROXY_HOPS`) |
| api → db | Truy vấn tham số hóa, quyền của tài khoản DB (hiện dùng chung một user cho cả migrate và chạy) |
| Người dùng → upload | Loại tệp, nội dung giả mạo, dung lượng, nơi lưu và quyền tải về |
| Phiên đăng nhập | Thời hạn JWT, lưu token ở `sessionStorage`, khóa tài khoản, rate limit |
| Thành phần bên thứ ba | Kết quả `npm audit` |
