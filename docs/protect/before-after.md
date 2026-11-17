# Bảng trước/sau — GĐ3b (vá code và hardening)

**Ngày chạy:** 17/11/2026, trên lab của dự án (Docker Desktop, dữ liệu giả). **NIST CSF 1.1:** PR.AC-1, PR.AC-4, PR.DS-1, PR.DS-2, PR.IP-1, PR.IP-12 (đối chiếu ID.RA-1/ID.RA-5 của GĐ2).

## 0. Cách đọc và nguồn số liệu

- Hai chế độ **baseline** và **hardened** dùng **cùng một mã nguồn**, chỉ khác tệp env. Bản vá 3b áp dụng cho cả hai. Vì vậy:
  - **TRƯỚC** = kết quả GĐ2 đã lưu ở `docs/identify/scans/` (không bị ghi đè).
  - **SAU** = kết quả chạy lại ngày 17/11 ở `docs/protect/raw/after-3b/…` (đường dẫn ghi ở mỗi bảng).
- Cấu hình đã quét lại: **hardened + WAF** (paranoia 1; thư mục `hardened-waf/`), **hardened không WAF** (`hardened-no-waf/`), và **baseline** (kiểm nhanh, `baseline/`).
- Công cụ: Nmap 7.98, OWASP ZAP `stable` (cùng image với GĐ2), `npm audit` (npm của máy host), `docker/scripts/identify-checks.mjs` (D1–D10, ma trận phân quyền 106 yêu cầu), bộ kiểm thử WAF (`docker/waf/tests/`: 26 ca hợp lệ, 21 ca tấn công).
- Mọi con số lấy từ lần chạy thật; chỗ nào là đánh giá của nhóm (điểm rủi ro) được ghi rõ ở mục 3.

| Ký hiệu thư mục SAU | Nội dung |
|---|---|
| `after-3b/hardened-waf/` | Nmap, ZAP (web + API), `checks.json`, `permission-matrix.json`, header, quyền DB, kiểm tra cổng LAN, `compose-ps.txt` |
| `after-3b/hardened-no-waf/` | Nmap, ZAP (web + API), `checks.json`, `permission-matrix.json` |
| `after-3b/baseline/` | `checks.json`, `permission-matrix.json` (kiểm nhanh sau vá) |
| `after-3b/npm-audit/` | `npm audit` backend/frontend, đầy đủ và `--omit=dev` |
| `after-3b-lan3-functional.json`, `after-3b-lan3-detection.json` | 26 ca hợp lệ và 21 ca tấn công, hardened + WAF (mẫu `A-UPL2` mới) |
| `after-3b-nowaf-functional.json`, `after-3b-nowaf-detection.json` | Như trên, hardened **không** WAF |
| `after-3b-baseline-functional.json` | 26 ca hợp lệ, baseline |

(Các tệp `after-3b-lan1-functional.json`, `after-3b-lan2-detection.json`, `after-3b/hardened/` là kết quả của lần vá 16/11, giữ nguyên; `lan2` dùng mẫu `A-UPL2` cũ.)

## 1. Bảng trước/sau theo hạng mục

### 1.1 Quét ứng dụng và hạ tầng

| Hạng mục | TRƯỚC (GĐ2) | SAU (17/11) | Nguồn SAU |
|---|---|---|---|
| ZAP — trang web (baseline passive) | Baseline: 1 Medium, 4 Low, 3 Info. Hardened: 1 Medium, 4 Low, 3 Info (Medium = "CSP Header Not Set"; Low = thiếu COEP/COOP/CORP/Permissions-Policy) | **Hardened + WAF: 1 Medium, 0 Low, 1 Info.** Không WAF: 1 Medium, 0 Low, 1 Info. Medium còn lại là "CSP: style-src unsafe-inline" (CSP đã có; cảnh báo chuyển từ "không có CSP" sang "còn `unsafe-inline` ở style") | `hardened-waf/zap-baseline.json`, `hardened-no-waf/zap-baseline.json` |
| ZAP — API (theo OpenAPI, chưa đăng nhập) | Baseline: 4 Low, 3 Info. Hardened: 2 Low, 3 Info | **Hardened + WAF và không WAF đều: 1 Low ("Unexpected Content-Type", 12 URL), 1 Info ("Client Error", 88 yêu cầu: chủ yếu 401/429)** | `hardened-waf/zap-api.json`, `hardened-no-waf/zap-api.json` |
| ZAP — mức High | 0 | 0 | như trên |
| Nmap từ ngoài (host) | 8080 mở (nginx); 4000 đóng | 8080 mở (nginx); 4000 đóng | `hardened-waf/nmap-external.txt` |
| Nmap trong mạng Docker | `web` 8080, `api` 4000 (banner "Node.js Express" ở baseline; hardened "remoteanything?"), `db` 5432 | `web` 8080, `api` 4000 (không nhận dạng được dịch vụ), `db` 5432; thêm `waf` 8080 (nginx) khi có WAF | `hardened-waf/nmap-internal.txt` |
| Cổng công khai | `0.0.0.0:8080` và `[::]:8080` (R-08) | Hardened: **chỉ `127.0.0.1:8080`**. Kiểm trực tiếp: 5 địa chỉ IPv4 của máy (192.168.56.1, 192.168.235.1, 192.168.20.1, 192.168.2.20, 172.26.0.1) đều từ chối kết nối (`http=000`), `127.0.0.1` trả 200 | `hardened-waf/lan-bind-check.txt`, `compose-ps.txt` |
| `npm audit` backend (toàn bộ) | 10 (1 critical, 3 high, 6 low) | **1 (1 high: `zod`)** | `npm-audit/backend.json` |
| `npm audit` backend `--omit=dev` | 4 (1 critical, 3 high) | **1 (1 high: `zod`)** | `npm-audit/backend-prod.json` |
| `npm audit` frontend (toàn bộ) | 12 (10 moderate, 2 high) | 12 (10 moderate, 2 high) — không đổi | `npm-audit/frontend.json` |
| `npm audit` frontend `--omit=dev` | 3 (2 moderate, 1 high: `zod`, `react-router-dom`) | 3 — không đổi (chấp nhận rủi ro, mục 3) | `npm-audit/frontend-prod.json` |

Ghi chú: cảnh báo "Unexpected Content-Type" của ZAP API (12 URL) do ZAP gọi các đường dẫn không thuộc API (ví dụ `/`, đường dẫn ngẫu nhiên) và nhận `text/html` (trang React, SPA fallback); không phải lỗ hổng và giống hệt GĐ2. Số "Client Error" 88 gồm cả các phản hồi `429` do giới hạn tần suất (có ở GĐ2 hardened: 88).

### 1.2 Kiểm tra cấu hình, xác thực, phân quyền (identify-checks D1–D10)

| Mã | Nội dung | Baseline TRƯỚC | Hardened TRƯỚC | Baseline SAU | **Hardened + WAF SAU** | Hardened không WAF SAU |
|---|---|:-:|:-:|:-:|:-:|:-:|
| D1a | Header web (5 loại) | Fail (3/5, thiếu CSP, HSTS) | Fail (3/5) | Fail (**4/5**, thiếu HSTS) | Fail (**4/5**, thiếu HSTS) | Fail |
| D1b | Header API | Fail | Pass | Fail | Pass | Pass |
| D1c | Không lộ `Server`/`X-Powered-By` | Fail | Fail (`Server: nginx`, không số phiên bản) | Fail | Fail | Fail |
| D2 | CORS Origin lạ | Fail (ACAO phản hồi `http://evil.example`) | Pass | Fail | **Pass** (không có ACAO) | Pass |
| D3 | Lỗi không lộ chi tiết | Pass | Pass | Pass | Pass | Pass |
| D4a | Swagger không công khai | Fail | Fail* | Fail | Fail* | Fail* |
| D4b | `/api/health` không lộ thông tin | Pass | Pass | Pass | Pass | Pass |
| D5a | Giới hạn tần suất (429) | Fail (không có 429) | Pass | Fail | **Pass** (429 từ lần 11) | Pass |
| D5b | Khóa tài khoản (423) | Fail | Pass | Fail | **Pass** (423 từ lần 6) | Pass |
| D5c/D5d | Mở khóa; đăng nhập lại | Info/Pass | Pass/Pass | Info/Pass | Pass/Pass | Pass/Pass |
| D6 | Ma trận phân quyền 106 yêu cầu | Pass (106/106) | Pass | **Pass (106/106)** | **Pass (106/106)** | **Pass (106/106)** |
| D7 | JWT (HS256, hạn ≤ 1 giờ) | Fail (30 ngày) | Pass | Fail (30 ngày; payload nay có `tv`, `aud`, `iss`) | **Pass** (1800 s; payload có `tv`, `aud`, `iss`) | Pass |
| D8a/b/c | Upload (loại, dung lượng, hợp lệ) | Pass/Pass/Pass | Pass | Pass | Pass | Pass |
| D9 | Chính sách mật khẩu | Fail | Pass | Fail** | **Pass** (4/4 mật khẩu yếu bị từ chối) | Pass |
| D10 | Sự kiện bảo mật trong `audit_logs` | Pass | Fail* | Pass | Fail* | Fail* |
| **Tổng** | | **8 Pass, 9 Fail, 1 Info** | **14 Pass, 4 Fail** | **8 Pass, 9 Fail, 1 Info** | **14 Pass, 4 Fail** | **14 Pass, 4 Fail** |

\* D4a Fail do `/api-docs` trả 200 nhưng đó là `index.html` của React (SPA fallback), không phải Swagger (`manual-checks.md` chú thích b); D10 Fail chỉ vì `password_changed=0` (ở hardened mọi lần đổi thử bị từ chối, nên đúng; chú thích d). Sau hiệu chỉnh hardened còn **2 Fail thật: D1a (thiếu HSTS) và D1c (`Server: nginx`)**, như GĐ2 nhưng D1a đã cải thiện 3/5 → 4/5.

\*\* **Phát hiện mới khi chạy lại (ghi vào `hardening-backlog.md` mục 7.6):** ở baseline, D9 đổi mật khẩu thử của `employee10` thành công, rồi bước "khôi phục" của script dùng token cũ bị từ chối 401 do JWT-01 (đổi mật khẩu vô hiệu token cũ). Mật khẩu `employee10` bị đổi; đã khôi phục bằng SQL sau khi chạy (không đổi mã nguồn). Ở hardened không bị ảnh hưởng vì mật khẩu yếu bị từ chối ngay.

### 1.3 Kiểm thử chức năng và tấn công qua WAF

| Hạng mục | TRƯỚC | SAU |
|---|---|---|
| `npm test` backend | 46/46 | **68/68** (chạy lại 17/11); `npm run lint` sạch |
| 26 ca hợp lệ — hardened + WAF | 26/26, 0 chặn nhầm | **26/26, 0 chặn nhầm** (`after-3b-lan3-functional.json`) |
| 26 ca hợp lệ — hardened không WAF | 26/26 | **26/26** (`after-3b-nowaf-functional.json`) |
| 26 ca hợp lệ — baseline | 26/26 | **26/26** (`after-3b-baseline-functional.json`) |
| 21 ca tấn công — hardened + WAF | 19 ModSecurity + 1 Nginx 400 + 1 lọt (`A-UPL2` → **201**) | **19 ModSecurity + 1 Nginx 400 + 1 ứng dụng từ chối (`A-UPL2` → 415) + 0 lọt** (`after-3b-lan3-detection.json`, mẫu `A-UPL2` vô hại mới) |
| 21 ca tấn công — hardened **không WAF** | (không có số liệu GĐ3a cho cấu hình này) | 0 ModSecurity, 1 Nginx 400, **3 ứng dụng từ chối** (`A-SQLI4` → 400 do kiểm tra đầu vào, `A-UPL1` .php → 415, `A-UPL2` → 415), **17 lọt tới ứng dụng** (`after-3b-nowaf-detection.json`) |
| `A-UPL2` ở baseline | 201 | **415** (cùng mã nguồn) — `after-3b-baseline` |
| 5 ca "logic" (JWT, CORS, mật khẩu yếu, Swagger, dò mật khẩu) | WAF cho qua cả 5 | WAF vẫn cho qua cả 5 (lỗi cấu hình/logic, không thuộc WAF); ở hardened ứng dụng trả 400 (mật khẩu yếu), 401 (Swagger), `401×5, 423×2, 429×5` (dò mật khẩu) |

Giải thích ca không WAF: "lọt" nghĩa là yêu cầu tới được ứng dụng chứ không phải tấn công thành công. 17 ca tấn công dạng chuỗi (SQLi, XSS, RCE, quét…) tới ứng dụng ở cấu hình không WAF; WAF là lớp chặn chúng sớm, mã vẫn phải an toàn (truy vấn tham số hóa, rà soát ở backlog mục 2).

### 1.4 Quyền DB, upload, xác thực, header (bằng chứng trực tiếp)

| Hạng mục | TRƯỚC | SAU | Nguồn SAU |
|---|---|---|---|
| Vai trò kết nối DB của ứng dụng | `itdesk` = superuser, chủ sở hữu bảng (`rolsuper = t`) | **`itdesk_app`**: không superuser/createdb/createrole/replication (cả 4 cột `f`); `itdesk_backup` chỉ đọc. `itdesk` (bootstrap) chỉ dùng lúc khởi tạo | `hardened-waf/db-roles.txt` |
| Thao tác trái phép bằng `itdesk_app` | Được phép (superuser) | `DELETE`/`UPDATE audit_logs` → `permission denied for table audit_logs`; `CREATE TABLE` → `permission denied for schema public`; `DROP TABLE users` → `must be owner of table users`; đọc `schema_migrations` → `permission denied` | `hardened-waf/db-app-denied.txt` |
| Upload nội dung mã trong `.txt` (`A-UPL2`) | 201, lưu tệp | **415**, `upload_rejected` với `reason: executable_content`, `size: 34` | `after-3b-lan3-detection.json`; `audit_logs` |
| JWT | 30 ngày (baseline), 30 phút (hardened); không `iss`/`aud`; đổi mật khẩu không thu hồi token | 30 phút ở hardened; `iss`/`aud`/`tv`; thuật toán ghim HS256; đổi/đặt lại mật khẩu → token cũ 401 (`token_revoked`) | `hardened-waf/checks.json` D7; `tests/hardening.test.js` |
| Dò mật khẩu | Baseline: 12 lần sai đều 401; hardened: 429 từ lần 11, 423 từ lần 6 | Hardened: `401,401,401,401,401,423,423,423,423,423,429,429`; **thêm:** đổi mật khẩu sai cũng tính vào khóa; quên mật khẩu 3 lần/15 phút/email | `hardened-waf/checks.json` D5a/D5b |
| Header trang tĩnh | `X-Frame-Options`, `nosniff`, `Referrer-Policy` (3/5) | **+ `Content-Security-Policy`**, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`; chưa HSTS | `hardened-waf/static-headers.txt` |
| Header API | Thiếu `Cache-Control: no-store`, `Permissions-Policy` | Có cả hai (khi `SECURITY_HEADERS=full`) | `hardened-waf/api-headers.txt` |
| Token đặt lại mật khẩu trong log | Ghi vào log JSON | Hardened (`MAIL_MOCK_LOG_LINK=false`): không ghi | `tests/hardening.test.js`; backlog 7.2 |
| Thư viện băm `bcrypt` | 5.1.1 (kéo `tar`: 1 critical + 2 high) | 6.0.0; không còn `tar`/`node-pre-gyp`; hash `$2b$` cũ vẫn xác minh được | `npm-audit/backend-prod.txt`; backlog 7.1 mục 6 |

## 2. Phân tầng "WAF vs vá code"

| Nhóm rủi ro | WAF chặn được? | Biện pháp ở ứng dụng/cấu hình | Bằng chứng |
|---|:-:|---|---|
| Injection (SQLi, XSS, command injection, path traversal, CRLF) — A03 | **Có** (ModSecurity, 17 ca) + 1 ca Nginx 400 | Truy vấn tham số hóa, danh sách trắng cột sắp xếp, kiểm tra đầu vào bằng schema (rà ở backlog mục 2: không có lỗi injection) | `after-3b-lan3-detection.json` (19 + 1 chặn); backlog mục 2 |
| Công cụ quét, tệp nhạy cảm, mẫu khai thác đã biết | **Có** (913100, 930130, 944150) | — (lớp bổ trợ) | như trên |
| Upload `.php` | **Có** (933110) | Danh sách loại/đuôi, magic bytes, tên UUID, `attachment` + `nosniff` | `A-UPL1` |
| **Upload mã trong nội dung tệp `.txt` (A-UPL2)** | **Không** — CRS paranoia 1 không đọc nội dung tệp; trước vá: 201 lọt | **Quét 8 KB đầu tệp văn bản, từ chối thẻ thực thi (415)**; ghi `upload_rejected` | `waf-on-hardened-detection.json` (201) → `after-3b-lan3-detection.json` (415); `audit_logs` |
| Phân quyền theo vai trò/đối tượng (A01) | **Không** (WAF không hiểu nghiệp vụ) | Kiểm tra tập trung ở tầng service, mặc định từ chối; ma trận 106/106 | `after-3b/*/permission-matrix.json` |
| Dò mật khẩu theo tài khoản (A07) | **Không** (12 lần sai đều tới ứng dụng) | Khóa sau 5 lần sai (423), giới hạn 10 lần/phút/IP (429), tính cả đổi mật khẩu sai; giới hạn quên mật khẩu theo email. Chặn IP: Fail2ban (GĐ5) | D5a/D5b |
| Vòng đời token JWT (A07/A02) | **Không** | Hạn 30 phút, ghim HS256, `iss`/`aud`, `tv` thu hồi khi đổi/đặt lại mật khẩu | D7; test JWT-01 |
| Chính sách mật khẩu yếu | **Không** | Tối thiểu 10 ký tự + phức tạp | D9 |
| CORS, Swagger, lộ lỗi (A05) | **Không** | Cấu hình hardened + chốt chặn khởi động ở production | D2, D4a, D3 |
| Đặc quyền DB (A05/A01) | **Không** | Vai trò `itdesk_app`/`itdesk_backup`, `audit_logs` chỉ thêm | `db-roles.txt`, `db-app-denied.txt` |
| Header bảo mật (CSP…) | **Không** (CRS không thêm header này) | CSP, Permissions-Policy, COOP/CORP ở Nginx `web`; `no-store` ở API | `static-headers.txt`, ZAP web |
| Thư viện lỗi thời (A06) | **Không** (lỗ hổng lúc cài đặt/logic thư viện) | Nâng `bcrypt` 6.0.0; chấp nhận `zod`, `react-router-dom` | `npm-audit/` |
| TLS/HSTS (A02) | **Chưa** (WAF chưa kết thúc TLS) | Chưa làm (NET-02, thuộc Bạn B) | D1a |
| Cổng công khai (A05) | **Một phần** (WAF là điểm vào duy nhất) | `WEB_BIND=127.0.0.1` ở hardened | `lan-bind-check.txt` |

Kết luận phân tầng: WAF xử lý lớp **chuỗi tấn công đã biết**; **nội dung tệp, phân quyền, xác thực, phiên, đặc quyền DB, cấu hình và thư viện bắt buộc vá ở ứng dụng/cấu hình**. Ca `A-UPL2` là minh họa: lọt WAF (201), được ứng dụng từ chối (415).

## 3. Điểm rủi ro trước/sau (thang của `risk-register.md`: L × I, 1–5)

**Quy tắc tính SAU (đánh giá của nhóm, dựa trên bằng chứng ở mục 1):** giữ nguyên Tác động (I) của tài sản trừ khi biện pháp giảm trực tiếp mức thiệt hại (R-05); Khả năng (L) về **1** khi rủi ro được xử lý và có phép thử xác nhận ("Đã xử lý"); giảm một phần khi còn điều kiện khai thác ("Giảm"); không đổi khi chưa làm ("Còn lại"); chấp nhận có phân tích ("Chấp nhận"). Điểm SAU là **ước lượng**, không phải số đo.

| Mã | Mô tả ngắn | TRƯỚC | SAU | Trạng thái | Căn cứ (SAU) |
|---|---|:-:|:-:|---|---|
| R-01 | Dò mật khẩu không giới hạn | 20 (5×4) | **8** (2×4) | **Giảm** | 423 từ lần 6, 429 từ lần 11 (D5a/b). Còn: dò chậm/phân tán IP; chặn IP là GĐ5 |
| R-02 | JWT 30 ngày, không thu hồi | 16 (4×4) | **4** (1×4) | Đã xử lý | D7: 1800 s; `tv` thu hồi khi đổi mật khẩu |
| R-03 | Mật khẩu yếu | 16 (4×4) | **4** (1×4) | Đã xử lý | D9: 4/4 bị từ chối |
| R-04 | Không TLS/HSTS | 12 (3×4) | **12** | **Còn lại** | D1a thiếu HSTS; cần NET-02 (Bạn B) |
| R-05 | Ứng dụng chạy bằng superuser | 10 (2×5) | **6** (2×3) | **Giảm** | `db-roles.txt`, `db-app-denied.txt`. Còn: ứng dụng bị chiếm vẫn đọc/ghi dữ liệu nghiệp vụ |
| R-06 | CORS cho Origin lạ | 9 (3×3) | **3** (1×3) | Đã xử lý | D2 Pass (hardened) |
| R-07 | Không có CSP | 9 (3×3) | **6** (2×3) | **Giảm** | CSP có; ZAP còn 1 Medium "style-src unsafe-inline" |
| R-08 | Cổng gắn mọi giao diện | 9 (3×3) | **3** (1×3) | Đã xử lý (hardened) | `lan-bind-check.txt`: 5 IP đều từ chối. Baseline vẫn `0.0.0.0` có chủ đích |
| R-09 | Chưa có cảnh báo/giám sát | 9 (3×3) | **6** (2×3) | **Giảm một phần** | `audit_logs` chỉ thêm (không sửa/xóa được); **chưa có cảnh báo**: thuộc GĐ4 |
| R-10 | Swagger công khai | 8 (4×2) | **2** (1×2) | Đã xử lý (hardened) | `/api/docs` → 401 |
| R-11 | Lộ banner | 8 (4×2) | **4** (2×2) | **Giảm** | D1c: còn `Server: nginx` (không số phiên bản); `X-Powered-By` đã ẩn |
| R-12 | `zod` 3.25.76 (high) | 6 (2×3) | **3** (1×3) | **Chấp nhận** | Còn trong `npm audit`; schema không có tập hợp ràng buộc, body ≤ 100 KB |
| R-13 | `bcrypt` → `tar` | 6 (2×3) | **3** (1×3) | Đã xử lý | Không còn trong `npm audit` (backend prod 4 → 1) |
| R-14 | Lỗi chi tiết/cấu hình dev | 6 (2×3) | **3** (1×3) | Đã xử lý | D3 Pass; production từ chối khởi động với cấu hình yếu |
| R-15 | `react-router-dom` | 4 (2×2) | **2** (1×2) | **Chấp nhận** | Còn trong `npm audit` frontend; điều hướng chỉ dùng đường dẫn nội bộ |
| R-16 | Thiếu COOP/COEP/CORP/Permissions-Policy | 2 (2×1) | **1** (1×1) | Đã xử lý | ZAP web: 4 Low → 0 |
| R-17 | Công cụ dev có cảnh báo | 2 (1×2) | **2** (1×2) | **Còn lại** | Frontend dev không đổi (vite, esbuild, typescript-eslint, minimatch); backend nay không còn cảnh báo (10 → 1 tổng) |
| **Tổng** | 17 rủi ro | **152** | **72** | | −53% |

Phân bố mức (thang sổ rủi ro): **TRƯỚC** 1 Nghiêm trọng, 2 Cao, 11 Trung bình, 3 Thấp. **SAU** 0 Nghiêm trọng, 0 Cao, 5 Trung bình (R-01, R-04, R-05, R-07, R-09), 12 Thấp.

**Phát hiện thêm khi rà mã (không có trong sổ GĐ2; điểm tạm ước lượng ở backlog):**

| Mã backlog | Nội dung | TRƯỚC | SAU | Trạng thái |
|---|---|:-:|:-:|---|
| UP-01 | Mã thực thi trong nội dung tệp `.txt` lọt WAF | 6 | **3** | Đã xử lý (`A-UPL2` 201 → 415) |
| LOG-01 | Token đặt lại mật khẩu ghi vào log | 6 | **3** | Đã xử lý (hardened) |
| JWT-01 | Đổi mật khẩu không vô hiệu token | 8 | **4** | Đã xử lý |
| RL-01 | Đổi mật khẩu sai/quên mật khẩu không bị giới hạn theo tài khoản/email | 6 | **3** | Đã xử lý |
| HDR-01 | API thiếu `Cache-Control: no-store`, `Permissions-Policy` | 4 | **2** | Đã xử lý |

## 4. Rủi ro còn lại (nêu thẳng)

| # | Rủi ro còn lại | Điểm SAU | Lý do / bước tiếp |
|---|---|:-:|---|
| 1 | **R-04: không có TLS/HSTS** — mật khẩu và token đi dạng rõ trên HTTP cổng 8080 | 12 | Cần kết thúc TLS ở WAF (NET-02, Bạn B); HSTS chỉ bật sau đó |
| 2 | **R-01: dò mật khẩu chậm hoặc từ nhiều IP** | 8 | Khóa theo tài khoản và giới hạn theo IP đã có; chặn IP tự động là Fail2ban (GĐ5) |
| 3 | **R-09: chưa có cảnh báo** | 6 | GĐ4 (Bạn B); nhật ký đã chỉ-thêm |
| 4 | **R-05: ứng dụng bị chiếm vẫn đọc/ghi được dữ liệu nghiệp vụ** | 6 | Quyền tối thiểu không thể loại bỏ hoàn toàn quyền cần cho nghiệp vụ |
| 5 | **R-07: CSP còn `style-src 'unsafe-inline'`** | 6 | Thư viện biểu đồ/UI chèn thuộc tính `style`; script nội tuyến vẫn bị chặn trừ 1 script đã băm (`sha256`) |
| 6 | **R-12 `zod`, R-15 `react-router-dom`** (chấp nhận) | 3, 2 | Nâng cấp là thay đổi lớn, rủi ro hồi quy lớn hơn lợi ích; đã phân tích khả năng khai thác |
| 7 | **R-17 công cụ dev** (LIB-04 chưa làm) | 2 | Frontend dev (vite, esbuild, typescript-eslint, minimatch) còn cảnh báo; không nằm trong image chạy |
| 8 | `Access-Control-Allow-Headers: *` luôn được gửi (do image WAF) | — | Không kèm `Access-Control-Allow-Origin` với origin lạ nên CORS vẫn có hiệu lực; chưa xử lý |
| 9 | Kiểm tra nội dung tệp chỉ bao phủ tệp văn bản | — | Ảnh/PDF chỉ kiểm tra byte đầu; tệp đa hình (*polyglot*) vẫn có thể lọt; tệp luôn tải về dạng đính kèm |
| 10 | `Server: nginx` còn (D1c) | 4 | Không có số phiên bản; chấp nhận |
| 11 | Một số kiểm tra mới chưa có test tự động (thời hạn token hết hạn, thông báo đăng nhập chung chung, giới hạn IP, CORS) | — | Đã xác nhận bằng phép thử trực tiếp; xem `hardening-backlog.md` mục 7.5 |

## 5. Nhận xét ngắn

**Cải thiện nổi bật.** (1) Rủi ro Nghiêm trọng và Cao về xác thực/phiên/mật khẩu (R-01, R-02, R-03) đều về mức Thấp hoặc Trung bình thấp nhờ cấu hình hardened cộng bản vá mã (thu hồi token, tính đổi mật khẩu sai vào khóa). (2) Ca upload duy nhất lọt WAF nay bị ứng dụng từ chối, chứng minh phòng thủ nhiều lớp. (3) Ứng dụng không còn chạy bằng superuser; nhật ký kiểm toán không sửa/xóa được bằng tài khoản ứng dụng. (4) ZAP web giảm từ 8 cảnh báo (1 Medium, 4 Low, 3 Info) xuống 2 (1 Medium, 1 Info); `npm audit` backend giảm 10 → 1 (production 4 → 1). (5) Hồi quy sạch: 68/68 test, 26/26 ca hợp lệ ở cả ba cấu hình, ma trận phân quyền 106/106 ở cả ba cấu hình.

**Chưa tốt / trung thực.** (1) Điểm rủi ro đổi ít hơn kỳ vọng ở R-04 (TLS) vì chưa làm; dữ liệu vẫn đi dạng rõ. (2) Ở baseline, các kiểm tra D1–D9 hầu như giống GĐ2 (8 Pass/9 Fail) vì baseline cố ý để cấu hình dễ dãi; **bản vá mã không thay đổi chế độ baseline**, chỉ cấu hình hardened mới đạt 14 Pass. (3) Phía frontend, `npm audit` không đổi (12; production 3). (4) Điểm "SAU" là ước lượng của nhóm theo quy tắc ở mục 3, không phải số đo; cần đọc cùng bằng chứng. (5) Mẫu `A-UPL2` mới là nội dung vô hại, dùng để tránh phần mềm diệt virus cách ly tệp; kết luận 415 là do nội dung `<?php`, đã xác nhận bằng bản ghi `upload_rejected`. (6) Bộ 21 ca tấn công là mẫu tiêu biểu, không thay thế đánh giá toàn diện.
