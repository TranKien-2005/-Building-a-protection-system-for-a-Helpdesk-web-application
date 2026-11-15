# Sổ đăng ký rủi ro — ITDesk, chế độ BASELINE (ID.RA-5)

- **Nguồn:** Nmap, OWASP ZAP (baseline + API), `npm audit`, kiểm tra cấu hình/phân quyền D1–D10 (`manual-checks.md`) ở chế độ **baseline**; các rủi ro còn tồn tại ở hardened được đánh dấu ở cột cuối.
- **Thời điểm:** 15/11/2026. Dữ liệu là dữ liệu giả của lab.
- **Thang điểm:** Khả năng (L) 1–5 × Tác động (I) 1–5. Mức: 1–5 Thấp; 6–12 Trung bình; 13–19 Cao; 20–25 Nghiêm trọng. Tác động dựa trên C-I-A của tài sản ở `data-classification.md` (tài sản có điểm C+I+A cao → tác động cao).
- **Tiêu chí Khả năng:** 5 = không cần điều kiện đặc biệt, đã quan sát trực tiếp bằng yêu cầu hợp lệ; 4 = dễ khai thác, đã quan sát cấu hình yếu; 3 = cần điều kiện thuận lợi; 2 = cần điều kiện hiếm hoặc chỉ tác động lúc cài đặt/phát triển; 1 = rất khó trong lab.
- Quy ước đường dẫn bằng chứng: `S/` = `docs/identify/scans/`; `MC` = `docs/identify/manual-checks.md`.

## 1. Danh sách rủi ro (giảm dần theo điểm)

| Mã | Mô tả phát hiện | Tài sản | OWASP | Nguồn + bằng chứng | L | I | Điểm | Mức | Biện pháp đề xuất | NIST | Còn ở hardened? |
|---|---|---|---|---|:-:|:-:|:-:|---|---|---|---|
| R-01 | Không có giới hạn tần suất và không khóa tài khoản: 12 lần đăng nhập sai liên tiếp đều trả 401, không có 429/423 → dò mật khẩu không bị cản | A-05, A-36…A-39 | A07 | D5a, D5b: `S/baseline/checks.json`, MC | 5 | 4 | **20** | Nghiêm trọng | Bật rate limit `/auth/*`, khóa tài khoản sau 5 lần sai; thêm chặn IP ở WAF/Fail2ban | PR.AC-7, DE.CM-1 | Đã xử lý (429 ở lần 11, 423 ở lần 6) |
| R-02 | JWT có hạn 30 ngày (2.592.000 s); không có cơ chế thu hồi → token bị lộ dùng được rất lâu | A-40, A-36 | A07, A02 | D7: `S/baseline/checks.json` | 4 | 4 | **16** | Cao | Hạ hạn JWT còn 30 phút–1 giờ; cân nhắc refresh/thu hồi | PR.AC-1 | Đã xử lý (30 phút) |
| R-03 | Chính sách mật khẩu yếu: chấp nhận mật khẩu 8–11 ký tự không phức tạp | D-06, A-39, A-36 | A07 | D9: `S/baseline/checks.json` | 4 | 4 | **16** | Cao | Tối thiểu 10 ký tự, yêu cầu chữ hoa/thường/số | PR.AC-1 | Đã xử lý |
| R-04 | Hệ thống phục vụ HTTP thuần (không TLS), không có HSTS trên trang web; mật khẩu và token đi dạng rõ trên đường truyền | A-25, A-04, D-12 | A02 | D1a; ZAP: `S/*/zap-baseline.json`; Nmap: `S/baseline/nmap-external.txt` (cổng 8080 http) | 3 | 4 | **12** | Trung bình | Đặt TLS (reverse proxy/WAF) và HSTS; chuyển HTTP→HTTPS | PR.DS-2 | **Còn** (trang tĩnh không có HSTS; API gửi HSTS nhưng vẫn là HTTP) |
| R-05 | Role DB của ứng dụng (`itdesk`) là superuser: lỗi ở tầng ứng dụng có thể dẫn tới toàn quyền trên DB, kể cả sửa `audit_logs` | A-06, A-31, D-09 | A05, A01 | MC mục 2 (`rolsuper = t`) | 2 | 5 | **10** | Trung bình | Tạo role quyền tối thiểu (chỉ CRUD các bảng cần), tách role migration | PR.AC-4 | **Còn** |
| R-06 | CORS phản hồi `Access-Control-Allow-Origin` cho Origin lạ (`http://evil.example`) và cả preflight | A-05 | A05 | D2: `S/baseline/checks.json` | 3 | 3 | **9** | Trung bình | Giới hạn `CORS_ORIGINS` theo danh sách cho phép | PR.IP-1 | Đã xử lý |
| R-07 | Trang web không có Content-Security-Policy (ZAP mức Medium; 3 URL) và thiếu HSTS | A-04, A-07, D-14 | A05 | ZAP: `S/baseline/zap-baseline.html`; D1a | 3 | 3 | **9** | Trung bình | Thêm CSP/HSTS vào `security-headers.conf` của Nginx hoặc ở WAF | PR.IP-1 | **Còn** (Nginx không thêm CSP ở cả hai chế độ) |
| R-08 | Cổng 8080 gắn vào mọi giao diện của máy host (`0.0.0.0` và `[::]`) → máy khác trong LAN truy cập được lab | A-25, A-01 | A05 | `docker compose ps`; Nmap: `S/baseline/nmap-external.txt` | 3 | 3 | **9** | Trung bình | Gắn `127.0.0.1:8080` khi chạy lab; đặt WAF làm điểm vào duy nhất | PR.AC-5 | **Còn** |
| R-09 | Chưa có cảnh báo/giám sát: sự kiện bảo mật chỉ nằm trong `audit_logs` và log JSON; log nằm cùng DB với role superuser nên có thể bị sửa | A-33, D-09, D-10 | A09 | D10, MC mục 3; `S/baseline/app-log-tail.jsonl` | 3 | 3 | **9** | Trung bình | GĐ4: ngưỡng cảnh báo, gửi Telegram, chuyển log ra ngoài DB | DE.CM-1, PR.PT-1 | **Còn** (sẽ xử lý ở Detect) |
| R-10 | Swagger UI công khai tại `/api/docs` (200), lộ danh mục endpoint | A-30, A-05 | A05 | D4a: `S/baseline/checks.json`; `S/baseline/openapi-export.json` | 4 | 2 | **8** | Trung bình | Tắt `ENABLE_SWAGGER` (hoặc chặn ở WAF) | PR.IP-1 | Đã xử lý (401) |
| R-11 | Lộ banner: `X-Powered-By: Express`; Nmap nhận diện "Node.js Express framework" ở cổng 4000 trong mạng nội bộ; `Server: nginx` | A-05, A-04 | A05 | D1c; ZAP API (10037, 5 URL): `S/baseline/zap-api.json`; `S/baseline/nmap-internal.txt` | 4 | 2 | **8** | Trung bình | Tắt `X-Powered-By` (helmet); ẩn `Server` ở WAF | PR.IP-1 | Một phần (còn `Server: nginx`, không kèm số phiên bản) |
| R-12 | Thư viện `zod` (back-end 3.25.76, front-end) thuộc khoảng `<4.6.6`: có thể cạn bộ nhớ khi kiểm tra tập hợp quá lớn (npm audit: high, thuộc production) | A-18, A-05 | A06 | `S/npm-audit-backend-prod.json`, `S/npm-audit-frontend-prod.json` | 2 | 3 | **6** | Trung bình | Nâng cấp zod 4.x (thay đổi lớn) hoặc giới hạn kích thước body/số phần tử; WAF giới hạn kích thước | PR.IP-12 | **Còn** |
| R-13 | `bcrypt` 5.1.1 phụ thuộc `@mapbox/node-pre-gyp` → `tar` (npm audit: critical/high) — lỗ hổng nằm ở khâu giải nén lúc **cài đặt**, không nằm trong đường chạy request | A-12, A-05 | A06, A08 | `S/npm-audit-backend-prod.json` | 2 | 3 | **6** | Trung bình | Nâng bcrypt 6.x; kiểm soát nguồn gói khi build | PR.IP-12 | **Còn** |
| R-14 | Cấu hình baseline bật `VERBOSE_ERRORS=true`, `NODE_ENV=development`: có thể lộ chi tiết lỗi khi xảy ra lỗi 500 (chưa quan sát được trong các kiểm tra) | A-05 | A05 | `backend/.env.baseline` (cấu hình); MC chú thích (a) | 2 | 3 | **6** | Trung bình | `VERBOSE_ERRORS=false`, `NODE_ENV=production` | PR.IP-1 | Đã xử lý (cấu hình) |
| R-15 | `react-router-dom` 6.30.6 trong khoảng bị ảnh hưởng (open redirect qua `<Link>`/`useNavigate`; npm audit: moderate, production) | A-22 | A06 | `S/npm-audit-frontend-prod.json` | 2 | 2 | **4** | Thấp | Nâng cấp react-router-dom 7.x khi có thời gian; kiểm tra các chỗ điều hướng theo dữ liệu người dùng | PR.IP-12 | **Còn** |
| R-16 | Thiếu COOP/COEP/CORP và Permissions-Policy (ZAP mức Low) | A-04 | A05 | ZAP: `S/baseline/zap-baseline.json` (plugin 90004, 10063) | 2 | 1 | **2** | Thấp | Thêm header tương ứng ở Nginx/WAF | PR.IP-1 | **Còn** (API đã có COOP/CORP; trang tĩnh chưa) |
| R-17 | Thư viện công cụ phát triển có cảnh báo (jest/deepmerge, typescript-eslint, vite/esbuild, minimatch) — chỉ ảnh hưởng máy phát triển/build, không nằm trong image chạy | A-08 | A06 | `S/npm-audit-backend.json`, `S/npm-audit-frontend.json` (trừ phần `-prod`) | 1 | 2 | **2** | Thấp | Nâng cấp khi thuận tiện; không ưu tiên | PR.IP-12 | **Còn** |

Số liệu mức: Nghiêm trọng 1; Cao 2; Trung bình 11; Thấp 3 (tổng 17).

### Các điểm đã kiểm tra và **không** phát hiện lỗi (không đưa vào sổ rủi ro)

- Phân quyền theo vai trò và theo đối tượng (ticket mật, `/api/admin/*`): 106/106 yêu cầu khớp ma trận (D6).
- Upload: từ chối `.exe`/`.html`/tệp giả đuôi (415), quá dung lượng (413), lưu tên UUID (D8).
- Mật khẩu lưu bằng bcrypt; log không chứa JWT/mật khẩu; PostgreSQL và API không publish ra máy host; container không chạy bằng root.
- ZAP không báo cảnh báo mức High ở cả hai chế độ. Kết quả này **không** chứng minh không có injection/XSS: ZAP API scan chạy khi chưa đăng nhập nên hầu hết endpoint trả 401.

## 2. Ma trận nhiệt 5×5 (số rủi ro ở mỗi ô)

Hàng = Khả năng (5 → 1), cột = Tác động (1 → 5).

| Khả năng \ Tác động | 1 | 2 | 3 | 4 | 5 |
|---|:-:|:-:|:-:|:-:|:-:|
| **5** | 0 | 0 | 0 | **1** (R-01) | 0 |
| **4** | 0 | **2** (R-10, R-11) | 0 | **2** (R-02, R-03) | 0 |
| **3** | 0 | 0 | **4** (R-06…R-09) | **1** (R-04) | 0 |
| **2** | **1** (R-16) | **1** (R-15) | **3** (R-12…R-14) | 0 | **1** (R-05) |
| **1** | 0 | **1** (R-17) | 0 | 0 | 0 |

Tổng các ô = 17 rủi ro.

## 3. Đề xuất cho Giai đoạn 3

| Nhóm xử lý | Rủi ro | Ghi chú |
|---|---|---|
| **Cần WAF** (Nginx + ModSecurity + CRS, Bạn B) | R-01 (chặn/giảm brute force theo IP kết hợp Fail2ban), R-04 (kết thúc TLS, HSTS), R-07/R-16 (thêm CSP và header), R-08 (WAF làm điểm vào duy nhất), R-10 (chặn đường dẫn tài liệu), R-11 (ẩn `Server`), R-12 (giới hạn kích thước body) | WAF bổ trợ nhưng không thay thế được việc vá cấu hình/code |
| **Cần chỉnh cấu hình** (đã có trong file env hardened) | R-02 (JWT 30 phút), R-03 (mật khẩu), R-06 (CORS), R-10 (Swagger), R-11 (`X-Powered-By`), R-14 (lỗi chi tiết), R-01 (rate limit + khóa) | Chỉ khác file cấu hình, cùng một mã nguồn |
| **Cần vá code / hạ tầng** (Bạn A, `backend-hardened`) | R-05 (role DB quyền tối thiểu — thay đổi migration/khởi tạo DB), R-07 (CSP trong `security-headers.conf` nếu không dùng WAF), R-09 (đẩy log ra ngoài DB, bảo vệ toàn vẹn) | Cần chạy lại D1–D10 và lập bảng trước/sau |
| **Cần nâng cấp thư viện** | R-12 (zod 4.x), R-13 (bcrypt 6.x), R-15 (react-router-dom 7.x), R-17 (dev toolchain) | Thay đổi lớn: phải chạy lại bộ kiểm thử; ưu tiên R-12 và R-13 |
| **Thuộc Detect/Respond** | R-09 | Ngưỡng cảnh báo từ D10; Telegram; Fail2ban |
