# Kiểm tra cấu hình và phân quyền — Baseline và Hardened (ID.RA-1)

- **Script:** [`docker/scripts/identify-checks.mjs`](../../docker/scripts/identify-checks.mjs) — chạy lại bằng `node docker/scripts/identify-checks.mjs <baseline|hardened> http://localhost:8080`.
- **Bằng chứng thô:** `scans/<mode>/checks.json`, `scans/<mode>/permission-matrix.json`, `scans/<mode>/app-log-tail.jsonl`, `scans/<mode>/nginx-access-tail.txt`, `scans/<mode>/upload-filenames.txt`.
- **Cách làm:** chỉ gửi yêu cầu HTTP hợp lệ tới hệ thống của dự án, dùng tài khoản demo (dữ liệu giả). Không sửa mã nguồn.
- **Thời điểm:** baseline 15/11/2026 03:04–03:08 UTC; hardened 15/11/2026 11:48–11:51 UTC.

## 1. Bảng so sánh Pass/Fail

| Mã | Hạng mục | Baseline | Hardened | Bằng chứng (baseline → hardened) |
|---|---|:-:|:-:|---|
| D1a | Header bảo mật trang web (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy) | **Fail** | **Fail** | Cả hai: có 3/5 (X-Frame-Options, X-Content-Type-Options, Referrer-Policy); thiếu CSP và HSTS. Do Nginx phục vụ trang tĩnh với `security-headers.conf` chỉ có 3 header; công tắc `SECURITY_HEADERS` chỉ tác động tới API |
| D1b | Header bảo mật trên API (`/api/health`) | **Fail** | **Pass** | Baseline 0/5 → Hardened 5/5 (helmet) |
| D1c | Không lộ `X-Powered-By` / `Server` | **Fail** | **Fail** (một phần) | Baseline: `X-Powered-By: Express` + `Server: nginx`. Hardened: đã bỏ `X-Powered-By`, còn `Server: nginx` (không kèm số phiên bản vì `server_tokens off`) |
| D2 | CORS không cho Origin lạ | **Fail** | **Pass** | Baseline: `Access-Control-Allow-Origin: http://evil.example` (GET và preflight 204). Hardened: không có header ACAO |
| D3 | Thông báo lỗi không lộ stack/đường dẫn/SQL | **Pass** | **Pass** | Cả hai: lỗi trả mã `VALIDATION_ERROR`/`UNAUTHENTICATED` chuẩn, không có stack. Xem chú thích (a) |
| D4a | Swagger/OpenAPI không công khai | **Fail** | **Pass** (xem chú thích b) | Baseline: `/api/docs`→200 (Swagger UI). Hardened: `/api/docs`→401 |
| D4b | `/api/health` không lộ thông tin nhạy cảm | **Pass** | **Pass** | Chỉ trả `status`, `db`, `uptime` |
| D5a | Giới hạn tần suất (429) | **Fail** | **Pass** | Baseline: 12 lần sai đều 401, không 429. Hardened: 401×5, 423×5, **429 bắt đầu ở lần 11** (giới hạn `/auth/*` 10 yêu cầu/phút) |
| D5b | Khóa tài khoản (423) | **Fail** | **Pass** | Baseline: không bao giờ khóa (ngưỡng 1000). Hardened: **423 bắt đầu ở lần 6** (ngưỡng 5) |
| D5c | Admin mở khóa qua API | Info | **Pass** | Baseline: không có tài khoản bị khóa. Hardened: `POST /api/admin/users/13/unlock`→200 |
| D5d | Tài khoản demo dùng lại được sau thử nghiệm | **Pass** | **Pass** | HTTP 200 |
| D6 | Ma trận phân quyền (106 yêu cầu × 3 vai trò, gồm ticket mật và `/api/admin/*`) | **Pass** | **Pass** | 106/106 khớp ma trận quyền ở cả hai chế độ (`permission-matrix.json`). Xem chú thích (c) |
| D7 | JWT: HS256, hạn ≤ 1 giờ, payload không chứa dữ liệu nhạy cảm | **Fail** | **Pass** | Cả hai: header `{"alg":"HS256","typ":"JWT"}`, payload gồm `sub, role, iat, exp`. Baseline hạn **2.592.000 s (30 ngày)** (`JWT_EXPIRES_IN=30d`); Hardened **1.800 s (30 phút)** (`30m`) |
| D8a | Upload: loại tệp không cho phép bị từ chối | **Pass** | **Pass** | `.exe`→415, `.html`→415, `tep.txt.exe`→415 |
| D8b | Upload: tệp quá dung lượng bị từ chối | **Pass** | **Pass** | 21 MB→413 ở cả hai (ngưỡng 20 MB baseline, 5 MB hardened) |
| D8c | Upload: tệp hợp lệ được chấp nhận, tên ngẫu nhiên | **Pass** | **Pass** | `hop-le.txt`→201; trên đĩa lưu tên UUID (`upload-filenames.txt`) |
| D9 | Chính sách mật khẩu | **Fail** | **Pass** | Baseline chấp nhận mật khẩu 8 ký tự (chữ thường), 9 ký tự, 11 ký tự không phức tạp (đều 200), chỉ từ chối mật khẩu 3 ký tự. Hardened từ chối cả bốn trường hợp (400) |
| D10 | Sự kiện bảo mật ghi vào `audit_logs` và log JSON | **Pass** | **Pass** (xem chú thích d) | Baseline: `login_failed=12, forbidden_access=20, password_changed=6, attachment_uploaded=1, login_success=5`. Hardened: `login_failed=10, account_locked=1, forbidden_access=20, attachment_uploaded=1, login_success=5, password_changed=0` |

**Tổng hợp (D1a…D10 theo kết quả script):** Baseline 8 Pass / 9 Fail / 1 Info (18 mục); Hardened 14 Pass / 4 Fail theo script (D1a, D1c, D4a, D10). Sau khi hiệu chỉnh các chú thích (b) và (d), Hardened còn **2 Fail thật** (D1a, D1c).

### Chú thích

- **(a) Giới hạn của D3.** Script gọi `/api/khong-ton-tai` khi chưa đăng nhập nên nhận `401`, và gọi JSON sai cú pháp nhận `400`. Để bổ sung, đã gọi thủ công thêm các yêu cầu có token (`/api/tickets/abc`, `/api/tickets/9999…`, `?sort=zzz`, `?q='`, `/api/nope`) ở chế độ baseline: tất cả trả lỗi có cấu trúc (400/404 hoặc 200) và không có stack hay chi tiết SQL. Cấu hình baseline có `VERBOSE_ERRORS=true` nhưng các yêu cầu hợp lệ trên không gây lỗi 500 nên chưa quan sát được kiểu lộ lỗi này; **không kết luận được** rằng baseline an toàn về lỗi chi tiết.
- **(b) D4a ở hardened.** Script ghi Fail vì `/api-docs` trả `200`. Kiểm tra lại: phản hồi là `text/html`, 1.156 byte — chính là trang `index.html` của React (Nginx dùng quy tắc SPA trả `index.html` cho mọi đường dẫn), **không phải Swagger**. Đây là dương tính giả của script; Swagger thật chỉ lộ ở baseline (`/api/docs`→200). Ở baseline, `/api-docs` cũng là trang SPA.
- **(c) D6.** Ma trận gồm 106 yêu cầu, bao phủ ticket mật (người tạo, kỹ thuật viên được giao, admin được 200; người khác 404), danh sách ticket không chứa ticket mật ngoài quyền, nhóm `/api/admin/*` (employee/agent nhận 403), và việc employee không được đổi `priority`. Các thao tác ghi của admin (`POST/PATCH /admin/*`) chỉ kiểm tra việc employee/agent bị chặn, không thực thi bằng admin để tránh tạo dữ liệu.
- **(d) D10 ở hardened.** Script ghi Fail chỉ vì `password_changed=0`: ở hardened mọi lần đổi mật khẩu thử đều bị từ chối (đúng mong đợi) nên không có sự kiện đổi thành công. Các sự kiện còn lại (`login_failed`, `account_locked`, `forbidden_access`, `login_success`, `attachment_uploaded`) đều có. Log JSON của api ở hardened còn có thêm sự kiện `rate_limited` (32 dòng trong 300 dòng cuối) và `user_unlocked`.

## 2. Phát hiện bổ sung (không nằm trong script)

| Nội dung | Kết quả | Bằng chứng |
|---|---|---|
| Mật khẩu người dùng lưu dạng băm bcrypt | Tốt | Cột `users.password_hash` có tiền tố `$2b$` (truy vấn trực tiếp DB lab) |
| Role DB ứng dụng `itdesk` là superuser | **Yếu** (cả hai chế độ) | `select rolsuper from pg_roles where rolname='itdesk'` → `t` |
| PostgreSQL lắng nghe `*` nhưng không publish cổng | Chấp nhận được | `listen_addresses='*'`; Nmap từ máy host không thấy 5432 (xem `scans/*/nmap-external.txt`); `pg_hba`: `host all all all scram-sha-256` |
| Log không chứa mật khẩu/JWT | Tốt | `grep eyJ` trên `app-log-tail.jsonl`: 0 dòng (cả hai chế độ) |
| Không có TLS (HTTP thuần ở cổng 8080) nhưng hardened gửi HSTS từ API | Ghi nhận | Header `Strict-Transport-Security` trên API ở hardened; trang tĩnh không có HSTS |
| Container chạy user không phải root | Tốt | `api`: uid 1000 `node`; `web`: uid 101 `nginx`; `privileged=false` |

## 3. Đầu vào cho giai đoạn Detect

Các sự kiện đã xuất hiện trong `audit_logs` và log JSON (`event`): `login_success`, `login_failed`, `account_locked`, `user_unlocked`, `forbidden_access`, `confidential_ticket_viewed`, `password_changed`, `attachment_uploaded`, `rate_limited` (chỉ log JSON). Đây là nguồn dữ liệu cho ngưỡng cảnh báo ở GĐ4 (nhiều lần đăng nhập sai, nhiều lỗi 403, đổi vai trò).
