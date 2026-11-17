# GĐ3a — WAF (Nginx + ModSecurity + OWASP CRS): hướng dẫn dùng

Chương báo cáo: [`docs/report/05-protect-waf.md`](../report/05-protect-waf.md). Ảnh cần chụp thật: [`screenshots-can-chup.md`](screenshots-can-chup.md).

## 1. Vận hành

| Việc | Lệnh |
|---|---|
| Bật WAF (hardened) | `docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d` |
| Bật WAF (baseline) | như trên, đổi `.env.hardened` → `.env.baseline` |
| Tắt WAF (về như cũ) | `docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.baseline down`, rồi `up -d --remove-orphans` **chỉ với** `-f docker-compose.yml` |
| Chỉ ghi log, không chặn | `WAF_RULE_ENGINE=DetectionOnly docker compose … up -d waf` (PowerShell: `$env:WAF_RULE_ENGINE='DetectionOnly'`) |
| Đổi paranoia | `WAF_PARANOIA=2 docker compose … up -d waf` (mặc định 1; mức 2 chặn nhầm luồng tạo ticket/bình luận, xem chương 5.1.4) |
| Đổi cổng WAF | `WEB_PORT=8081` |
| Luật loại trừ riêng | `docker/waf/rules/` (dải ID 1000000–1001999) |

Lưu ý: ở hardened, `/auth/*` giới hạn 10 yêu cầu/phút; chạy script kiểm thử liên tiếp cần chờ hơn 1 phút giữa các lần.

## 2. Kiểm thử (`docker/waf/tests/`)

| Script | Lệnh | Kết quả |
|---|---|---|
| Phát hiện/chặn + Rule ID + anomaly score | `node docker/waf/tests/detection.mjs <nhãn>` (thêm `WAF_AUDIT=0` nếu chạy không có WAF) | `docs/protect/raw/<nhãn>-detection.json` |
| Luồng hợp lệ (employee/admin/agent) | `node docker/waf/tests/functional.mjs <nhãn>` | `docs/protect/raw/<nhãn>-functional.json` |
| Độ trễ 50 yêu cầu | `node docker/waf/tests/latency.mjs <nhãn>` | `docs/protect/raw/<nhãn>-latency.json` |
| Trích mẫu audit log rút gọn | `node docker/waf/tests/extract-audit-sample.mjs` | `docs/protect/raw/waf-audit-sample.json` |
| Chạy MỘT ca, in gọn 1 dòng (demo) | `node docker/waf/tests/detection.mjs <nhãn> --only A-SQLI2` (nhiều ca: `--only A-SQLI2,A-XSS1`) | 1 dòng/ca; lưu X-Test-Id ca cuối vào `docs/protect/raw/last-test-id.json`; không chạy dò mật khẩu, không ghi đè file kết quả đầy đủ |
| In log dễ đọc của ca vừa chạy | `node docker/waf/tests/show-audit.mjs --last` (hoặc `--id <X-Test-Id>`; hoặc `--uri "OR 1=1"` để tìm yêu cầu mới nhất có URI chứa đoạn đó, ví dụ yêu cầu gửi từ trình duyệt) | Thời gian, IP, URI, hành động, anomaly score, Rule ID |

Kịch bản quay video/chụp ảnh khoảng 2 phút (từng bước, lệnh copy-paste, thuyết minh): [`demo-waf.md`](demo-waf.md).

Chỉ chạy với lab của dự án. Mỗi yêu cầu có header `X-Test-Id` để đối chiếu với audit log.

## 3. Audit log ModSecurity — dành cho GĐ4 (Detect) và GĐ5 (Fail2ban)

**Vị trí:** trong container `itdesk-waf-1`: `/var/log/modsecurity/audit/audit.json`; volume Docker `itdesk_waf_logs` (đường dẫn trong volume: `audit/audit.json`). Đọc nhanh:

```
# Git Bash: thêm MSYS_NO_PATHCONV=1 ở đầu mỗi lệnh docker exec dưới đây (nếu không, đường dẫn /var/log bị đổi sai)
MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 tail -n 5 /var/log/modsecurity/audit/audit.json
MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 cat /var/log/modsecurity/audit/audit.json > waf-audit.jsonl   # chép ra máy host
```

**Định dạng:** mỗi dòng là **một** đối tượng JSON `{"transaction": {...}}` (JSON Lines). Cấu hình: `SecAuditLogFormat JSON`, `SecAuditLogType Serial`, `SecAuditEngine RelevantOnly`.

**Chỉ những giao dịch "đáng chú ý" mới được ghi:** có luật khớp, hoặc phản hồi có mã 4xx (trừ 404) / 5xx (`SecAuditLogRelevantStatus ^(?:5|4(?!04))`). Yêu cầu bình thường mã 200/201 không có luật khớp thì **không** có dòng log. Hệ quả: đăng nhập sai (401), bị cấm (403), bị giới hạn tần suất (429) đều có dòng, kể cả khi không có luật CRS nào khớp (`messages` rỗng/không có).

**Các trường quan trọng** (đường dẫn trong dòng JSON **gốc**). [`raw/waf-audit-sample.json`](raw/waf-audit-sample.json) là bản **rút gọn** của 8 sự kiện thật: bỏ body/headers/response và làm phẳng tên trường (`client_ip`, `uri`, `http_code`, `is_interrupted`, `action`, `anomaly_score`, `rules[]`, `decision_rule`):

| Thông tin | Trường | Ví dụ / ghi chú |
|---|---|---|
| Thời gian | `transaction.time_stamp` | `Mon Nov 16 03:21:47 2026` (múi giờ UTC của container, định dạng ctime, **không** phải ISO 8601) |
| IP client | `transaction.client_ip` | Trong lab chạy trên Docker Desktop (Windows) mọi yêu cầu từ máy host đều hiện `172.18.0.1` (cổng mạng Docker), **không** phải IP máy gọi; Fail2ban chặn IP này sẽ chặn cả máy host. IP thật chỉ khác khi gọi từ máy khác trong LAN |
| Phương thức, URI | `transaction.request.method`, `transaction.request.uri` | `GET`, `/api/tickets?q=...` (URI gồm cả query string) |
| User-Agent | `transaction.request.headers["User-Agent"]` | tên khóa có thể là `User-Agent` hoặc `user-agent` tùy client |
| Mã phản hồi | `transaction.response.http_code` | `403` khi bị chặn |
| Hành động | `transaction.is_interrupted` | `true` = ModSecurity đã chặn (deny/403); `false` = cho qua (kể cả khi luật có khớp ở chế độ `DetectionOnly`) |
| Rule ID | `transaction.messages[].details.ruleId` | chuỗi, ví dụ `"942100"`. Một giao dịch có nhiều phần tử (mỗi luật khớp một phần tử) |
| Thông điệp luật | `transaction.messages[].message` | ví dụ `SQL Injection Attack Detected via libinjection` |
| Mức nghiêm trọng | `transaction.messages[].details.severity` | `"2"` CRITICAL (5 điểm), `"3"` ERROR (4), `"4"` WARNING (3), `"5"` NOTICE (2) |
| Tệp luật | `transaction.messages[].details.file` | ví dụ `REQUEST-942-APPLICATION-ATTACK-SQLI.conf` |
| **Anomaly score tổng** | không có trường riêng: lấy từ phần tử `messages[]` có `details.ruleId == "949110"`, thông điệp dạng `Inbound Anomaly Score Exceeded (Total Score: 15)` | tách bằng regex `Total Score:\s*(\d+)`. Nếu không có 949110 (chưa vượt ngưỡng) thì cộng điểm theo `severity` của các luật phát hiện. Các luật `949*`, `959*`, `980*` là luật tổng hợp/ra quyết định, không tính là luật phát hiện |
| ID giao dịch | `transaction.unique_id` | dùng để đối chiếu |

Gợi ý cho GĐ4/GĐ5:

- **Detect (cảnh báo):** đếm theo `client_ip` các dòng có `is_interrupted == true` (nhiều lần bị chặn) hoặc `response.http_code` 401/403/429 trong một cửa sổ thời gian; gửi kèm danh sách `ruleId` và `anomaly score`.
- **Fail2ban:** mỗi sự kiện bị chặn nằm trên **một dòng** có cả `"client_ip":"…"` và `"is_interrupted":true`; regex dạng `^\{"transaction":\{"client_ip":"<HOST>".*"is_interrupted":true` (**chưa kiểm thử**, cần thử trong GĐ5). Thời gian cần đọc từ `time_stamp` (không phải ISO), hoặc dùng thời điểm đọc dòng. Nhớ lưu ý IP `172.18.0.1` ở trên (nên thêm `ignoreip` hoặc chạy demo từ máy khác).
- Audit log của **ứng dụng** (đăng nhập sai, khóa tài khoản…) nằm ở log JSON của `api`/bảng `audit_logs`, bổ sung cho log WAF; xem `docs/identify/manual-checks.md` mục 3.

---

## GĐ3b — vá code và hardening: ghi chú vận hành và dành cho Bạn B (GĐ4/GĐ5)

Backlog và quyết định: [`hardening-backlog.md`](hardening-backlog.md). Mọi thay đổi dưới đây áp dụng cho **cả** baseline và hardened (cùng mã nguồn), trừ khi ghi khác.

### Sự kiện log mới (chỉ THÊM, không đổi tên/định dạng sự kiện cũ)

| Sự kiện (`action` trong `audit_logs` và `event` trong log JSON) | Khi nào | Trường đáng chú ý (`metadata`) |
|---|---|---|
| `upload_rejected` | Tệp đính kèm bị từ chối | `reason`: `type_or_extension`, `content_mismatch`, `executable_content` (tệp văn bản chứa `<?php`, `<script`…), `too_large`; `mime`; `ext` |
| `token_revoked` | Đổi hoặc đặt lại mật khẩu vô hiệu mọi token cũ của tài khoản | `reason`: `password_changed` hoặc `password_reset` |
| `login_failed` (sự kiện cũ, **thêm giá trị** `reason`) | Nhập sai mật khẩu hiện tại khi đổi mật khẩu | `reason: bad_current_password`, `attempts`; vượt ngưỡng thì có `account_locked` như đăng nhập |
| `rate_limited` (sự kiện cũ, nay **cũng ghi vào `audit_logs`**) | Quên mật khẩu quá 3 lần/15 phút cho cùng một email (`FORGOT_PER_EMAIL_MAX`) | `scope: forgot_password_email` |

Tên và cấu trúc các sự kiện hiện có (`login_success`, `login_failed`, `account_locked`, `forbidden_access`, `password_changed`, `attachment_uploaded`…) **không đổi**. Thân lỗi JSON của API có thêm trường `requestId` (trùng header `X-Request-ID` và trường `request_id` trong log) để đối chiếu.

**Lưu ý cho playbook GĐ5 (Respond):** token đăng nhập bị vô hiệu **tự động** khi đổi/đặt lại mật khẩu (`token_revoked`); khóa hoặc vô hiệu hóa tài khoản có hiệu lực ngay (ứng dụng nạp lại người dùng từ DB ở mỗi yêu cầu); đổi vai trò cũng có hiệu lực ngay. Vì vậy playbook **có thể dùng** "đặt lại mật khẩu" hoặc "khóa/vô hiệu hóa tài khoản" làm bước ngăn chặn mà **không cần** thêm bước "buộc đăng xuất". Không có API "đăng xuất mọi thiết bị" riêng.

**Lưu ý cho GĐ4 (Detect):** liên kết đặt lại mật khẩu (chứa token) **không còn nằm trong log** ở hardened (`MAIL_MOCK_LOG_LINK=false`); baseline vẫn ghi để demo luồng quên mật khẩu.

### Biến cấu hình mới (đã thêm vào `.env.example`; `backend/.env.baseline` và `backend/.env.hardened` cục bộ bị `.gitignore` nên **mỗi người phải thêm vào bản của mình**)

| Biến | Ý nghĩa | Baseline | Hardened |
|---|---|---|---|
| `APP_DB_USER` / `APP_DB_PASSWORD` | Vai trò PostgreSQL quyền tối thiểu của ứng dụng (bắt buộc; mật khẩu chỉ ký tự `[A-Za-z0-9_-]`) | đặt | đặt |
| `BACKUP_DB_USER` / `BACKUP_DB_PASSWORD` | Vai trò chỉ đọc cho `pg_dump` (GĐ6) | đặt | đặt |
| `MAIL_MOCK_LOG_LINK` | Ghi liên kết đặt lại mật khẩu (chứa token) vào log | `true` | `false` |
| `WEB_BIND` | Giao diện mạng công khai cổng `WEB_PORT` (áp dụng cho `web` và `waf`) | `0.0.0.0` | `127.0.0.1` |
| `FORGOT_PER_EMAIL_MAX` | Giới hạn quên mật khẩu theo email trong 15 phút (mặc định 3) | mặc định | mặc định |
| `MIGRATE_DATABASE_URL` | Kết nối đặc quyền cho migrate/seed (compose tự đặt; không đặt = dùng `DATABASE_URL`) | — | — |

Ở `NODE_ENV=production` ứng dụng **từ chối khởi động** nếu: `JWT_SECRET` yếu (chứa từ mẫu như `secret`/`lab`/`test` hoặc < 16 ký tự khác nhau), `VERBOSE_ERRORS=true`, `CORS_ORIGINS=*`, hoặc đang kết nối DB bằng superuser. Baseline dùng `NODE_ENV=development` nên không bị ảnh hưởng.

### Vai trò PostgreSQL và vai trò bootstrap

| Vai trò | Quyền | Dùng cho |
|---|---|---|
| `itdesk` (= `POSTGRES_USER`, bootstrap) | superuser, chủ sở hữu bảng | **Chỉ lúc khởi tạo:** `migrate`, `seed`, tạo/cập nhật vai trò (`backend/src/db/roles.js`). Server api **không nhận** thông tin kết nối này (`docker-entrypoint.sh` gỡ `MIGRATE_DATABASE_URL` khỏi tiến trình server) |
| `itdesk_app` | không phải superuser/không tạo DB/role/không replication; chỉ `SELECT/INSERT/UPDATE` trên các bảng cần thiết (không bao giờ `DELETE`); **`audit_logs` chỉ `SELECT, INSERT`** (không sửa/xóa được log); không đụng `schema_migrations`; không có quyền tạo đối tượng ở schema `public` | Tiến trình api |
| `itdesk_backup` | chỉ `SELECT` trên mọi bảng và sequence (đủ cho `pg_dump`); giới hạn 5 kết nối | Sao lưu GĐ6 |

Bảng mới ở migration sau này **mặc định chưa có quyền** cho `itdesk_app` cho đến khi được thêm vào `APP_GRANTS` trong `backend/src/db/roles.js` (fail-closed; `migrate` in cảnh báo). Vai trò được tạo lại tự động sau mỗi `migrate` (kể cả sau `docker/scripts/reset-db.sh`).

Lệnh kiểm tra quyền (không lộ mật khẩu): `docker exec -e PGPASSWORD="$(grep ^APP_DB_PASSWORD= backend/.env.hardened | cut -d= -f2-)" itdesk-db-1 psql -U itdesk_app -d itdesk -c "delete from audit_logs"` → `permission denied for table audit_logs`.

### Cổng công khai và quét

Với `WEB_BIND=127.0.0.1`, cổng 8080 chỉ gắn vào máy host (không còn `0.0.0.0` và `[::]`). Đã kiểm tra: container vẫn truy cập được cả `http://host.docker.internal:8080` (Docker Desktop chuyển tiếp về loopback của host) lẫn `http://waf:8080` từ bên trong mạng `itdesk_default`, nên quét ZAP/Nmap bằng container vẫn dùng được cả hai đích.

### Header bảo mật mới

- **API** (`SECURITY_HEADERS=full`): `Cache-Control: no-store`, `Permissions-Policy`.
- **Trang tĩnh (Nginx `web`)**, mọi chế độ: `Content-Security-Policy` chặt (script chỉ cùng nguồn + 1 script nội tuyến xác định bằng hash; không tải tài nguyên ngoài), `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`. Sửa script nội tuyến trong `frontend/index.html` thì chạy `node docker/scripts/csp-hash.mjs` và cập nhật hash trong `docker/nginx/security-headers.conf`. HSTS chưa bật vì chưa có TLS.

### Không ghi đè bằng chứng GĐ2

`node docker/scripts/identify-checks.mjs <thư-mục-ghi>` ghi kết quả vào `docs/identify/scans/<thư-mục-ghi>/`. Chạy lại bộ kiểm tra "sau" bằng `node docker/scripts/identify-checks.mjs ../../protect/raw/after-3b/hardened http://localhost:8080` để kết quả vào `docs/protect/raw/after-3b/hardened/` và **không đè** `docs/identify/scans/baseline|hardened/`.
