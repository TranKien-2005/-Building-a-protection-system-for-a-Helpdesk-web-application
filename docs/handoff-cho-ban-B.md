# Bàn giao GĐ3b (Bạn A) → GĐ4 Detect và GĐ5 Respond (Bạn B)

Cập nhật 16/11/2026. Đọc kèm [`docs/protect/README.md`](protect/README.md) (mục "GĐ3b") và [`docs/protect/hardening-backlog.md`](protect/hardening-backlog.md) (mục 7). Mọi nội dung chỉ áp dụng cho **lab của nhóm**.

> **Cập nhật 17/11 (tối):** GĐ4 (Detect) đã được cài sẵn trong `docker/detect/` (quy tắc R1–R7 theo đúng bảng 3.3 bên dưới, gửi Telegram) và có tài liệu ở `docs/detect/`. Bạn B **không phải viết lại**: chạy thử, rà ngưỡng, rồi dùng cho GĐ5 (Respond). Quy tắc R1–R7 trong bộ này do phía Bạn A định nghĩa (xem `docs/detect/README.md` mục 5); nếu R1–R7 của Bạn B khác, đối chiếu và thống nhất.

**Tóm tắt:** mã nguồn đã vá (cùng một mã cho baseline và hardened, khác nhau ở file env). Bạn cần (1) thêm 4 nhóm biến vào file env cục bộ, (2) biết các sự kiện log mới/đổi, (3) không sửa backend/frontend.

---

## 1. Biến `.env` mới

`backend/.env.baseline` và `backend/.env.hardened` bị `.gitignore` nên **không có trên Git**: bạn phải tự thêm vào bản của mình (mẫu ở `.env.example` và `backend/.env.example`). `docker-compose.yml` sẽ báo lỗi `Thiếu APP_DB_PASSWORD` nếu thiếu.

| Biến | Ý nghĩa | Baseline | Hardened |
|---|---|---|---|
| `APP_DB_USER` | Tên vai trò PostgreSQL của ứng dụng (quyền tối thiểu) | `itdesk_app` | `itdesk_app` |
| `APP_DB_PASSWORD` | Mật khẩu vai trò trên. **Tự sinh ngẫu nhiên** (chuỗi dài, chỉ gồm `[A-Za-z0-9_-]`); không dùng chung với mật khẩu khác; không đưa lên Git/tài liệu | tự sinh | tự sinh (có thể khác baseline) |
| `BACKUP_DB_USER` | Vai trò chỉ đọc cho `pg_dump` (GĐ6) | `itdesk_backup` | `itdesk_backup` |
| `BACKUP_DB_PASSWORD` | Mật khẩu vai trò sao lưu. **Tự sinh ngẫu nhiên**, cùng quy tắc ký tự | tự sinh | tự sinh |
| `MAIL_MOCK_LOG_LINK` | Có ghi liên kết đặt lại mật khẩu (chứa token) vào log hay không | `true` (để demo luồng quên mật khẩu) | `false` (log không chứa token) |
| `WEB_BIND` | Giao diện mạng mà cổng công khai `WEB_PORT` (mặc định 8080) gắn vào; áp dụng cho `web` và `waf` | `0.0.0.0` | `127.0.0.1` |

Biến tùy chọn: `FORGOT_PER_EMAIL_MAX` (giới hạn quên mật khẩu theo email trong 15 phút, mặc định 3). `MIGRATE_DATABASE_URL` do `docker-compose.yml` tự đặt, không cần khai trong env.

Ví dụ sinh mật khẩu (Git Bash): `openssl rand -hex 24`. Giá trị thật chỉ nằm trong file env cục bộ.

Ở `NODE_ENV=production` (hardened) ứng dụng **từ chối khởi động** nếu `JWT_SECRET` yếu (chứa từ mẫu như `secret`/`lab`/`test` hoặc ít hơn 16 ký tự khác nhau), `VERBOSE_ERRORS=true`, `CORS_ORIGINS=*`, hoặc kết nối DB bằng superuser. Nếu container `api` thoát ngay sau khi khởi động, xem `docker logs itdesk-api-1`.

---

## 2. Cổng và mạng

| Từ đâu | Địa chỉ | Hardened | Baseline |
|---|---|---|---|
| Trình duyệt/curl trên máy host | `http://localhost:8080` (qua WAF khi dùng `docker-compose.waf.yml`) | Được | Được |
| Máy khác trong mạng LAN | `http://<IP-máy-host>:8080` | **Không** (chỉ gắn `127.0.0.1`) | Được (`0.0.0.0`) |
| Container khác trong mạng Docker `itdesk_default` (ví dụ ZAP, Fail2ban, script cảnh báo) | `http://waf:8080` | Được | Được |
| Container chạy trên Docker Desktop muốn đi qua cổng của host | `http://host.docker.internal:8080` | Được (Docker Desktop chuyển tiếp về loopback của host; đã kiểm tra 16/11) | Được |

Ghi chú:
- Có WAF: chỉ `waf` publish cổng ra host; `web` chỉ `expose 8080` trong mạng Docker; `api` không publish cổng.
- Ứng dụng đặt sau 2 lớp proxy (`waf → web → api`) nên `TRUST_PROXY=2`: IP trong log ứng dụng và `audit_logs` là IP client thật theo `X-Real-IP`. Khi thử từ chính máy host, WAF thấy IP cổng Docker (ví dụ `172.18.0.1`): phải thêm vào `ignoreip` của Fail2ban hoặc thử từ máy khác (xem `docs/protect/README.md`).
- Không dùng Kali trong nhóm: thử nghiệm từ máy host hoặc từ container trong mạng Docker.

---

## 3. Sự kiện log

### 3.1 Hai nơi ghi

| Nơi | Đường dẫn | Nội dung |
|---|---|---|
| **Log JSON** của ứng dụng (pino) | `/var/log/itdesk/app.log` trong container `api`, volume `itdesk_logs`; cũng ra `docker logs itdesk-api-1` | Mỗi dòng JSON có trường `event` (tên sự kiện), `ip`, `user_id`, `entity_type`, `entity_id`, kèm các trường metadata |
| **Bảng `audit_logs`** (PostgreSQL) | Cột `action`, `actor_id`, `entity_type`, `entity_id`, `ip`, `user_agent`, `metadata` (JSONB), `created_at` | Cùng sự kiện, có cấu trúc, truy vấn được bằng SQL |

Hàm `audit()` ghi **cả hai nơi** với mọi sự kiện, **trừ** `rate_limited` do giới hạn theo IP (xem 3.3).

### 3.2 Sự kiện cũ KHÔNG đổi tên, không đổi cấu trúc

`login_success`, `login_failed`, `account_locked`, `user_unlocked`, `forbidden_access`, `confidential_ticket_viewed`, `password_changed`, `attachment_uploaded`, `attachment_downloaded`, `rate_limited`, `role_changed`, `ticket_*`, `comment_created`, `password_reset_requested`, `password_reset`, `user_created/activated/deactivated`, `user_department_changed`, `department_created`, `category_created`. Quy tắc đang viết dựa trên các tên này vẫn dùng được; thay đổi chỉ là **thêm**.

### 3.3 Bảng sự kiện cần chú ý

| Sự kiện | Nơi ghi | Trường chính | Gợi ý dùng cho cảnh báo |
|---|---|---|---|
| `login_failed` | log JSON + `audit_logs` | `reason` ∈ {`unknown_email`, `locked`, `inactive`, `bad_password`, **`bad_current_password`** (mới)}, `attempts`, `ip`, `user_id` | **Dò mật khẩu đăng nhập (R2):** chỉ đếm các dòng có `reason` **khác** `bad_current_password`. Nếu có nhiều `bad_current_password` (đổi mật khẩu sai nhiều lần) thì báo cảnh báo **riêng**, mức TRUNG BÌNH, nội dung "đổi mật khẩu sai nhiều lần" |
| `account_locked` | log JSON + `audit_logs` | `user_id`, `ip`; **không có trường `reason`** | **R3:** nguồn có thể là đăng nhập sai **hoặc đổi mật khẩu sai** (cùng ngưỡng 5 lần, cùng hàm xử lý). Để ghi nguồn vào cảnh báo, tra `login_failed` ngay trước đó của cùng `user_id` lấy `reason` |
| `rate_limited` **(giới hạn theo IP)** | **Chỉ log JSON** | `ip`, `path` (không có `metadata.scope`); **không** vào `audit_logs` | Nhiều dòng cùng `ip` trong thời gian ngắn = đang bị giới hạn; `/auth/*` giới hạn 10 lần/phút/IP ở hardened. Đọc từ file/`docker logs`, không đọc từ SQL |
| `rate_limited` **(quên mật khẩu theo email, mới)** | log JSON + `audit_logs` | `metadata.scope = 'forgot_password_email'`; `entity_id` = người bị nhắm; `ip` = người gọi. Phản hồi API vẫn là 200 chung chung | Quên mật khẩu vượt 3 lần/15 phút cho cùng một email: dấu hiệu làm ngập hộp thư hoặc dò tài khoản. **Hai dạng `rate_limited` có cấu trúc khác nhau: quy tắc phải xử lý cả hai** (dạng có `path` và dạng có `scope`) |
| `upload_rejected` **(mới)** | log JSON + `audit_logs` | `metadata.reason` ∈ {`type_or_extension`, `content_mismatch`, `executable_content`, `too_large`}, kèm `mime`, `ext` hoặc `size` | **R7 (tải tệp đáng ngờ):** `executable_content` (tệp văn bản chứa `<?php`, `<script`…) và `content_mismatch` (nội dung không khớp loại khai báo) mức cao hơn `too_large` |
| `token_revoked` **(mới)** | log JSON + `audit_logs` | `metadata.reason` ∈ {`password_changed`, `password_reset`} | **Chỉ ghi nhận, không cảnh báo** (là hệ quả bình thường của đổi/đặt lại mật khẩu). Dùng làm mốc thời gian trong biên bản sự cố |
| `password_changed`, `password_reset` | log JSON + `audit_logs` | `user_id`, `ip` | Đổi mật khẩu bất thường (ngay sau chuỗi đăng nhập sai) |
| `forbidden_access` | log JSON + `audit_logs` | `entity_type: route`, `entity_id` = đường dẫn bị từ chối, `metadata.method`, `ip`, `user_id` | Nhiều lần 403 từ một người dùng/IP |
| `role_changed` | log JSON + `audit_logs` | `metadata.from`/`metadata.to` (vai trò cũ/mới), `user_id` (người thực hiện), `entity_id` (người bị đổi) | Đổi vai trò bất thường |
| `confidential_ticket_viewed` | log JSON + `audit_logs` | `entity_id` (ticket), `metadata.via` | Xem ticket nhạy cảm |

Khác:
- Thân lỗi JSON của API có thêm `requestId` (trùng header `X-Request-ID` và trường `request_id` trong log) để đối chiếu một yêu cầu giữa WAF, Nginx và ứng dụng.
- Ở hardened, liên kết đặt lại mật khẩu **không còn** trong log (`MAIL_MOCK_LOG_LINK=false`); đừng viết quy tắc dựa vào việc thấy token trong log. Baseline vẫn ghi (dòng `[MAIL-MOCK] đặt lại mật khẩu`).
- Ở hardened, mã trạng thái liên quan: đăng nhập sai quá ngưỡng → `423` (khóa tài khoản), vượt giới hạn IP → `429`.
- Audit log của WAF (ModSecurity, JSON, một dòng một sự kiện) nằm ở `/var/log/modsecurity/audit/audit.json` trong container `waf` (volume `itdesk_waf_logs`); cấu trúc xem `docs/protect/README.md`. Lưu ý WAF chặn trước khi yêu cầu tới ứng dụng, nên một lần bị chặn chỉ có ở log WAF, không có ở `audit_logs`.

---

## 4. Playbook GĐ5 (Respond)

- **Không cần bước "buộc đăng xuất".** Đổi hoặc đặt lại mật khẩu đã **tự vô hiệu** mọi token cũ của tài khoản (sự kiện `token_revoked`; token cũ nhận 401).
- Khóa hoặc vô hiệu hóa tài khoản, và đổi vai trò, có hiệu lực **ngay** (ứng dụng nạp lại người dùng từ DB ở mỗi yêu cầu).
- Vậy bước **ngăn chặn** có thể dùng: chặn IP (Fail2ban), khóa/vô hiệu hóa tài khoản, hoặc đặt lại mật khẩu.
- Không có API "đăng xuất mọi thiết bị" riêng; không cần thêm.
- Token cấp trước bản vá GĐ3b (không có `iss`/`aud`) bị từ chối: người dùng phải đăng nhập lại một lần.

---

## 5. Lệnh chạy (Git Bash trên Windows, ở thư mục `itdesk/`)

Hardened + WAF:

```bash
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened ps
```

Baseline + WAF: thay `.env.hardened` bằng `.env.baseline`. Không WAF: bỏ `-f docker-compose.waf.yml`.

Dựng lại image sau khi đổi mã: thêm `--build`. Chuyển cấu hình (baseline ⇄ hardened) bằng cách chạy lại `up -d` với `--env-file` khác.

Làm sạch DB (xóa dữ liệu, chạy lại migration và seed; cần `api` đang chạy):

```bash
docker/scripts/reset-db.sh --yes             # thêm --uploads để xóa luôn tệp đính kèm
```

Vai trò quyền tối thiểu được tạo lại tự động sau mỗi lần migrate (kể cả sau `reset-db.sh`).

Đọc log trên Git Bash (cần `MSYS_NO_PATHCONV=1` khi đường dẫn bắt đầu bằng `/`):

```bash
docker logs itdesk-api-1 2>&1 | tail -n 20
MSYS_NO_PATHCONV=1 docker exec itdesk-api-1 tail -n 20 /var/log/itdesk/app.log
MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 tail -n 1 /var/log/modsecurity/audit/audit.json
```

Hardened giới hạn `/auth/*` 10 lần/phút/IP: khi chạy script có đăng nhập, chờ hơn 1 phút giữa các lần chạy, nếu không sẽ nhận 429 và làm sai kết quả thử.

---

## 6. Vai trò DB quyền tối thiểu

Ứng dụng **không** chạy bằng superuser nữa:

| Vai trò | Quyền | Dùng cho |
|---|---|---|
| `itdesk` (bootstrap, `POSTGRES_USER`) | superuser, chủ sở hữu bảng | Chỉ lúc khởi tạo: migrate, seed, tạo vai trò. Tiến trình server `api` **không nhận** thông tin này |
| `itdesk_app` | `SELECT/INSERT/UPDATE` trên bảng cần thiết, **không bao giờ `DELETE`**; `audit_logs` chỉ `SELECT, INSERT` (không sửa/xóa được log); không tạo được đối tượng ở schema `public`; không đọc `schema_migrations` | Tiến trình `api` |
| `itdesk_backup` | chỉ `SELECT` (đủ cho `pg_dump`) | Sao lưu GĐ6 |

Hệ quả cho bạn:
- Script cảnh báo/Fail2ban **không** nên ghi vào bảng của ứng dụng bằng `itdesk_app` (không có quyền). Đọc `audit_logs` thì dùng `itdesk_backup` (chỉ đọc) hoặc đọc log JSON; nếu cần bảng riêng, tạo bằng vai trò bootstrap `itdesk`.
- Muốn thử quyền: `docker exec -e PGPASSWORD="$(grep ^APP_DB_PASSWORD= backend/.env.hardened | cut -d= -f2-)" itdesk-db-1 psql -U itdesk_app -d itdesk -c "delete from audit_logs"` → `permission denied for table audit_logs`. (Lệnh không in mật khẩu.)
- Bảng mới ở migration sau này mặc định **chưa có quyền** cho `itdesk_app` (an toàn theo mặc định); thêm vào `APP_GRANTS` trong `backend/src/db/roles.js` là việc của Bạn A.

---

## 7. Việc Bạn B KHÔNG được làm

- **Không sửa** `backend/` và `frontend/` (kể cả "chỉ thêm một dòng log"). Cần thêm sự kiện hay trường log thì nhắn Bạn A; thay đổi chỉ-thêm và có test.
- **Không đổi tên** hoặc đổi cấu trúc sự kiện cũ (mục 3.2). Quy tắc của bạn phải đọc đúng tên hiện có.
- **Không sửa** `docker-compose.yml`, `docker/nginx/`, bộ luật WAF đã chốt của GĐ3a nếu không thống nhất lại với Bạn A (ảnh hưởng số liệu đã đo).
- **Không đưa** mật khẩu/khóa thật, giá trị trong `.env.*` vào Git, tài liệu, ảnh chụp hay tin nhắn. Ảnh chụp có lệnh dùng mật khẩu phải che hoặc lấy mật khẩu qua `grep … | cut`, như ví dụ ở mục 6.
- **Không commit/push** thay người khác; không ghi đè `docs/identify/scans/` (kết quả GĐ2) và `docs/protect/raw/` của lần đo đã chốt: kết quả mới ghi vào thư mục/nhãn mới.
- **Không** thử nghiệm ngoài lab; không đẩy hệ thống ra Internet.

## 8. Còn dang dở ở phía Bạn A (để bạn biết)

- Quét lại ZAP/Nmap/`npm audit` và bảng trước/sau: `[chờ 3b-3]`.
- TLS ở WAF và HSTS (NET-02, R-04): thuộc phần của bạn, chưa làm.
- Ưu tiên theo thứ tự sử dụng: (1) thêm biến env, (2) chạy `up -d` hardened + WAF, (3) viết quy tắc theo bảng 3.3, (4) đối chiếu R1–R7 với bảng 3.3 và báo lại nếu có quy tắc bị ảnh hưởng.
