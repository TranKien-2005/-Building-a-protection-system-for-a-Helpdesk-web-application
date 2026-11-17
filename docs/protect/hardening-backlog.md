# Backlog hardening GĐ3b — vá code, PostgreSQL quyền tối thiểu, quản lý lỗ hổng thư viện

- **Giai đoạn:** 3b — PROTECT (PR.AC-1, PR.AC-4, PR.DS-1, PR.DS-2, PR.IP-1, PR.IP-12). Người phụ trách: Bạn A.
- **Ngày lập:** 16/11/2026. **Trạng thái:** backlog đã được duyệt và **đã thực hiện (Prompt 3b-2)**; xem mục 7 cho quyết định đã duyệt và kết quả từng hạng mục.
- **Nguồn:** `docs/identify/risk-register.md` (17 rủi ro, mục 3 "Đề xuất cho Giai đoạn 3"), `docs/identify/comparison.md`, `docs/identify/manual-checks.md`, `docs/identify/scans/npm-audit-*.json`, `docs/protect/` và `docs/report/05-protect-waf.md` (21 ca tấn công), cộng với việc **đọc trực tiếp mã nguồn** (mục 2).
- **Tiền đề:** baseline và hardened dùng **cùng một mã nguồn**, khác nhau ở `.env`. Bản vá áp dụng cho cả hai chế độ; bằng chứng "trước" là `docs/identify/scans/baseline/` và `hardened/`.

## 0. Tóm tắt

1. **Mã nguồn đã khá chắc ở các lớp cốt lõi** (truy vấn tham số hóa, phân quyền tập trung ở `scopeSql`, JWT ghim HS256, nạp lại người dùng từ DB mỗi request, đã kiểm tra magic bytes khi upload). Phần lớn chênh lệch baseline/hardened là **cấu hình**. Vì vậy backlog "vá code" ngắn hơn dự kiến; phần việc lớn nhất là **PostgreSQL quyền tối thiểu (R-05)**.
2. **Phát hiện thêm khi rà mã** (không có trong sổ rủi ro): mã trong nội dung tệp văn bản lọt qua (A-UPL2) và cả ứng dụng lẫn WAF đều không chặn; token đặt lại mật khẩu bị ghi vào log; API thiếu `Cache-Control: no-store`; đổi mật khẩu không vô hiệu token cũ; `change-password` không tính vào bộ đếm khóa; lỗi `4xx` của body-parser bị che thành 500.
3. **Thư viện:** nâng `bcrypt` 5 → 6 **loại bỏ 3 trong 4 cảnh báo production** của backend (gồm cảnh báo *critical* `tar`) với rủi ro thấp. `zod` 3 → 4 và `react-router-dom` 6 → 7 là thay đổi lớn, rủi ro lợi ích thấp trong ngữ cảnh ITDesk (xem mục 3) → đề xuất để "nếu còn thời gian" hoặc chấp nhận.
4. **Nhóm "làm chắc chắn": 7 việc, ≈ 115 phút** (đã gồm chạy hồi quy), nằm trong giới hạn 2 giờ.

## 1. Bảng backlog

**Cột "WAF":** Có / Một phần / Không — dựa trên `docs/protect` và kết quả 21 ca (19 ModSecurity chặn, 1 Nginx từ chối, 1 lọt qua: `A-UPL2`).
**Ưu tiên:** **1** = làm chắc chắn, **2** = làm nếu còn thời gian, **3** = chấp nhận và ghi vào báo cáo (xem mục 3).
**Điểm** = Khả năng × Tác động theo `risk-register.md`; "(mới)" = phát hiện thêm khi rà mã, tạm ước lượng cùng thang.

| ID | Rủi ro / nguồn | Mô tả | Điểm | WAF | Biện pháp đề xuất | Tệp dự kiến sửa | Cách kiểm chứng | NIST | Ưu tiên |
|---|---|---|:-:|:-:|---|---|---|---|:-:|
| **UP-01** | Phát hiện thêm (ca A-UPL2, OWASP A04/A05) | Tệp `text/plain` chỉ bị kiểm tra "không chứa byte NUL" (`attachmentService.js:22`). Nội dung `<?php …` trong `.txt` được lưu (201) và **lọt qua WAF** (`docs/protect/raw/waf-on-hardened-detection.json`, ca `A-UPL2`). Khi tải về đã có `attachment` + `nosniff` nên rủi ro thực tế thấp, nhưng thiếu lớp phòng thủ nội dung và thiếu sự kiện log từ chối | 6 (mới) | **Không** | Với `text/plain`: từ chối nếu 8 KB đầu chứa thẻ mã thực thi (`<?php`, `<?=`, `<script`, `<%`, `#!/`…); ghi sự kiện **mới** `upload_rejected` (cả khi `fileFilter` từ chối đuôi/loại và khi magic bytes sai); giữ nguyên mã lỗi 415 | `backend/src/services/attachmentService.js` (+ `auditService` dùng sẵn), `backend/tests/uploads.test.js` | Test mới: tải `.txt` chứa `<?php`/`<script>` → 415 và có dòng `upload_rejected`; chạy lại ca `A-UPL2` (`detection.mjs … --only A-UPL2`) → **không còn 201** ở tầng ứng dụng; tệp hợp lệ `L-UPLOAD`/`L-UPLOAD2` vẫn 201 | PR.IP-1, PR.DS-6 | 1 |
| **DB-01** | **R-05** (10), liên quan R-09 | Ứng dụng kết nối DB bằng `itdesk` = `POSTGRES_USER`, là **superuser** và chủ sở hữu mọi bảng (`docker-compose.yml:16,60`; `manual-checks.md` mục 2: `rolsuper = t`). Lỗi tầng ứng dụng dẫn tới toàn quyền DB, kể cả sửa/xóa `audit_logs` | 10 | **Không** | Tạo vai trò **`itdesk_app`** (NOSUPERUSER, NOCREATEDB, NOCREATEROLE; chỉ `SELECT/INSERT/UPDATE/DELETE` trên bảng cần thiết, `USAGE` trên sequence; **`audit_logs` chỉ `INSERT` + `SELECT`**, không `UPDATE/DELETE`); `itdesk_backup` chỉ đọc (cho `pg_dump` ở GĐ6); thu hồi `CREATE` trên schema `public` của vai trò thường. `migrate`/`seed` chạy bằng vai trò bootstrap hiện có; api chạy bằng `itdesk_app` (thêm biến mật khẩu qua env, không hard-code). Tạo vai trò **idempotent trong entrypoint** (volume cũ không chạy lại script `initdb`) | `backend/src/db/migrate.js` hoặc migration/ script SQL mới, `backend/docker-entrypoint.sh`, `docker-compose.yml`, `backend/.env.example`, `.env.baseline/.env.hardened`, `backend/src/db/pool.js` (URL riêng cho migrate/seed), `backend/tests/` | Truy vấn kiểm tra: `SELECT rolname, rolsuper FROM pg_roles WHERE rolname LIKE 'itdesk_%'` → `itdesk_app` `f`; thử `CREATE TABLE`/`DELETE FROM audit_logs`/`DROP` bằng `itdesk_app` → *permission denied*; `has_table_privilege`; test tích hợp "app chạy được toàn bộ luồng" (npm test, WAF functional 26/26, ma trận phân quyền 106 yêu cầu) | PR.AC-4, PR.DS-1, PR.PT-1 | 1 |
| **LIB-01** | **R-13** (6) | `bcrypt` 5.1.1 → `@mapbox/node-pre-gyp` → `tar`: 1 critical + 2 high trong production (`npm-audit-backend-prod.json`). Lỗ hổng ở khâu cài đặt, không nằm trong đường chạy request | 6 | **Không** (build-time) | Nâng `bcrypt` lên **6.0.0**. Đã kiểm `npm view bcrypt@6.0.0`: chỉ phụ thuộc `node-addon-api`, `node-gyp-build`; `engines.node >= 18` (Dockerfile dùng Node 20) → **không còn `tar`/`node-pre-gyp`**. Giao diện `hash`/`compare` không đổi, băm `$2b$` cũ vẫn xác minh được | `backend/package.json`, `backend/package-lock.json`, (xác nhận khi build image trên `node:20-bookworm-slim` không có công cụ biên dịch) | `npm audit --omit=dev` backend: 4 → 1 (chỉ còn `zod`); `npm test` pass; đăng nhập tài khoản seed (băm cũ) thành công sau khi nâng cấp; `docker compose … build api` thành công | PR.IP-12 | 1 |
| **HDR-01** | Phát hiện thêm; liên quan **R-16** (2) phần API | API không đặt `Cache-Control: no-store` (đã kiểm bằng `curl -I /api/health`: không có header này); phản hồi JSON có thể chứa ticket mật. Thiếu `Permissions-Policy` (ZAP, helmet 7 không đặt mặc định) | 4 (mới) | **Không** | Thêm middleware cho `/api`: `Cache-Control: no-store`, `Permissions-Policy` rỗng/hạn chế; chỉ khi `SECURITY_HEADERS=full` | `backend/src/app.js` | Test mới kiểm header; `curl -I` (hardened) thấy `Cache-Control: no-store`; ZAP API quét lại: cảnh báo liên quan giảm; test hiện có vẫn pass | PR.IP-1, PR.DS-5 | 1 |
| **HDR-02** | **R-07** (9), **R-16** (2) phần trang tĩnh; R-04 một phần | Trang React do Nginx của `web` phục vụ chỉ có 3 header (`docker/nginx/security-headers.conf`); **thiếu CSP**, Permissions-Policy, COOP/CORP; công tắc `SECURITY_HEADERS` không tác động lớp này. WAF CRS **không** thêm các header này. `index.html` có **1 script nội tuyến** và một số style nội tuyến → CSP cần băm (`sha256`) cho script và `style-src 'unsafe-inline'` | 9 | **Không** (chưa cấu hình) | Thêm vào `security-headers.conf`: CSP (`default-src 'self'; script-src 'self' 'sha256-…'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`), `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy: same-origin`. **HSTS chỉ có ý nghĩa khi có TLS** → để cho NET-02 | `docker/nginx/security-headers.conf` (và kiểm `docker/nginx/default.conf`), có thể `frontend/index.html` nếu bỏ script nội tuyến | `curl -I /` thấy CSP; **mở giao diện thật** kiểm tra không vỡ (đăng nhập, danh sách ticket, dashboard biểu đồ, tạo ticket, upload) và Console không có lỗi CSP; ZAP baseline quét lại: cảnh báo CSP (mức Medium) biến mất; WAF functional 26/26 | PR.IP-1 | 1 |
| **CFG-01** | **R-14** (6) phần mã; **R-02** (16) phần khởi động | (a) Lỗi trả về không có `request_id` trong thân (chỉ ở header `X-Request-ID`) → khó đối chiếu log. (b) Lỗi `4xx` của body-parser (charset/encoding không hỗ trợ) rơi xuống nhánh 500 và ghi stack (`core.js:80-86`). (c) Chỉ kiểm tra độ dài `JWT_SECRET ≥ 32` (`config/index.js:33-34`): secret mẫu `lab-baseline-…` hay giá trị lặp vẫn qua. (d) `VERBOSE_ERRORS`/`ENABLE_SWAGGER`/CORS `*` hoàn toàn do env, không có chốt chặn ở `NODE_ENV=production` | 6 | **Không** | Thêm `requestId` vào thân lỗi (trường mới, không đổi trường cũ); ánh xạ lỗi có `status` 4xx của body-parser; ở `NODE_ENV=production` **từ chối khởi động** nếu secret thuộc mẫu yếu/ít ký tự khác nhau hoặc `VERBOSE_ERRORS=true`/CORS `*`. Baseline (`NODE_ENV=development`) không bị ảnh hưởng | `backend/src/middlewares/core.js`, `backend/src/config/index.js`, `backend/tests/` (+ `docs/api-contract.md` ghi trường mới) | Test: lỗi 400/404/500 có `requestId`; gửi charset lạ → 4xx (không 500); khởi động giả lập secret yếu ở production → thoát có thông báo; baseline và hardened vẫn khởi động; `identify-checks` D3 vẫn Pass | PR.IP-1, PR.AC-1 | 1 |
| **LOG-01** | Phát hiện thêm (R-09 liên quan) | `forgotPassword` ghi **`reset_link` chứa token đặt lại mật khẩu** vào log JSON (`authService.js:118-126`; đã xác nhận có 1 dòng `reset_link` trong `/var/log/itdesk/app.log`). `redact` của pino chỉ che khóa `token` ở mức gốc, không che chuỗi trong `reset_link`. Ai đọc được log (và Fail2ban/Detect của Bạn B sắp đọc log) đều dùng được token trong 30 phút | 6 (mới) | **Không** | Chỉ ghi `reset_link` khi biến mới `MAIL_MOCK_LOG_LINK=true` (bật ở baseline để vẫn demo được luồng quên mật khẩu, tắt ở hardened); khi tắt chỉ ghi sự kiện `mail_mock` kèm 6 ký tự cuối băm hoặc không kèm token | `backend/src/services/authService.js`, `backend/src/config/index.js`, `.env.*`, `backend/tests/auth.test.js` | Test: hardened không có chuỗi token trong log; `grep reset_link` trên log hardened = 0; luồng quên/đặt lại mật khẩu ở baseline vẫn chạy | PR.DS-5, PR.PT-1 | 1 |
| **JWT-01** | **R-02** (16) phần còn lại | Hạn 30 phút đã có. Vai trò/khóa/vô hiệu hóa **có hiệu lực ngay** vì `authenticate` nạp lại người dùng từ DB (`core.js:39-48`). **Còn thiếu:** đổi mật khẩu hoặc đặt lại mật khẩu **không** vô hiệu token đã cấp (còn hiệu lực đến hết hạn); token không có `iss`/`aud` | 8 (mới) | **Không** | Thêm cột `token_version` (migration `002`), đưa vào claim `tv`, tăng khi đổi/đặt lại mật khẩu (và khi đổi vai trò nếu muốn); `authenticate` từ chối nếu `tv` không khớp; thêm `iss`/`aud`. Sự kiện **mới** `token_revoked` (tùy chọn). Token cũ không có `tv` coi là phiên bản 0 | `backend/migrations/002_*.sql`, `tokenService.js`, `authService.js`, `core.js`, `userService.js`, `tests/auth.test.js` | Test: đổi mật khẩu → token cũ nhận 401; đăng nhập lại hoạt động; token cũ ở thời điểm triển khai không bị hỏng hàng loạt ngoài ý muốn (tài liệu hóa) | PR.AC-1 | 2 |
| **RL-01** | **R-01** (20) phần còn lại | Đăng nhập: giới hạn theo **IP** (10/phút) + khóa theo **tài khoản** (5 lần) đã có. **Còn thiếu:** (a) đổi mật khẩu với mật khẩu hiện tại sai không tăng bộ đếm khóa (`authService.js:94-105`) → kẻ có token bị đánh cắp dò mật khẩu hiện tại chỉ bị giới hạn theo IP; (b) `forgot-password` chỉ giới hạn theo IP, không theo email; token cũ không bị vô hiệu khi yêu cầu token mới | 6 (mới) | **Không**; brute force theo IP: Fail2ban (GĐ5) | (a) tính lần sai vào `failed_login_count` và khóa như đăng nhập (sự kiện cũ `login_failed` giữ nguyên, thêm `reason: 'bad_current_password'`); (b) giới hạn theo email (khóa theo hash email) và vô hiệu token cũ khi tạo mới | `authService.js`, `rateLimit.js`, `routes/index.js`, `tests/auth.test.js` | Test: 6 lần đổi mật khẩu sai → 423; forgot-password nhiều lần cho cùng email → 429; `identify-checks` D5 vẫn Pass | PR.AC-1 | 2 |
| **LIB-02** | **R-12** (6) | `zod` 3.25.76 (backend **và** frontend) nằm trong khoảng `<4.6.6` (high: cạn bộ nhớ khi kiểm tra tập hợp quá lớn). **Phân tích khả năng khai thác:** schema của ITDesk **không có mảng/tập hợp ràng buộc**, body JSON bị giới hạn `100kb` (`app.js:41`) và WAF giới hạn phần không phải tệp 1 MB → khả năng khai thác thực tế rất thấp | 6 → ~2 | **Một phần** (giới hạn kích thước body) | Nâng lên `zod` 4.6.7 (thay đổi lớn: `z.setErrorMap` và mã lỗi `invalid_string`/`received` trong `utils/validation.js` phải viết lại; frontend cần `@hookform/resolvers` ≥ 5). **Đề xuất: chấp nhận**, giữ giới hạn body; chỉ nâng cấp nếu còn dư thời gian sau các việc ưu tiên 1 | `backend/package.json`, `backend/src/utils/validation.js`, `frontend/package.json`, form dùng `zodResolver` | `npm audit --omit=dev` giảm; toàn bộ test backend (46+) và build frontend; thông báo lỗi tiếng Việt vẫn đúng | PR.IP-12 | 2 / 3 |
| **LIB-03** | **R-15** (4) | `react-router-dom` 6.26 (npm audit: 6.0.0–7.17.0) — open redirect qua `<Link>`/`useNavigate` với dấu `\`. **Rà mã frontend:** mọi `navigate()` dùng đường dẫn nội bộ cố định hoặc `location.state.from` do `Guards.tsx` tự tạo (`AuthPages.tsx:38-39`), **không** nhận URL từ tham số người dùng → khó khai thác | 4 → ~1 | **Không** (phía trình duyệt) | Nâng 7.18.5 nếu dư thời gian (`react-router-dom` v7 tương thích ngược với ứng dụng v6, cần kiểm tra build/điều hướng); nếu không thì chấp nhận | `frontend/package.json`, `frontend/src` (import) | `npm audit --omit=dev` frontend; build; điều hướng/đăng nhập/chuyển trang thủ công | PR.IP-12 | 2 / 3 |
| **LIB-04** | **R-17** (2) | Công cụ dev: `jest`/`deepmerge`, `typescript-eslint`, `minimatch`, `vite`/`esbuild` (chỉ ảnh hưởng máy phát triển/build, không nằm trong image chạy) | 2 | **Không** | `npm audit fix` (không `--force`) cho phần "fix=true" (`typescript-eslint`, `minimatch`, `create-jest`/`jest-cli`); **không** nâng `vite` 5 → 8 | `backend/package-lock.json`, `frontend/package-lock.json` | `npm audit` tổng giảm; `npm test`, `npm run build`, `npm run lint` vẫn chạy | PR.IP-12 | 2 / 3 |
| **NET-01** | **R-08** (9) | Cổng 8080 gắn `0.0.0.0` và `[::]` → máy khác trong LAN truy cập được lab (`docker-compose.yml` mục `web.ports`, `docker-compose.waf.yml`) | 9 | **Một phần** (WAF là điểm vào duy nhất) | Thêm biến `WEB_BIND` (mặc định `127.0.0.1`) cho phần `ports` của `web`/`waf`. **Cần xác nhận:** nếu máy tấn công thử nghiệm là máy ảo Kali thì phải truy cập qua IP của host → `127.0.0.1` sẽ chặn nhầm | `docker-compose.yml`, `docker-compose.waf.yml`, README | `docker compose ps` cột PORTS; Nmap từ máy khác không thấy 8080 | PR.AC-5 | 2 (cần xác nhận) |
| **NET-02** | **R-04** (12) | Không có TLS; mật khẩu và token đi dạng rõ ở cổng 8080. Image WAF có sẵn máy chủ TLS với chứng chỉ tự ký | 12 | **Có thể** (kết thúc TLS ở WAF) | **Phối hợp Bạn B** (thuộc WAF, GĐ3a): bật cổng HTTPS của WAF (chứng chỉ tự ký, chỉ cho lab), thêm HSTS ở lớp này. Không nằm trong code ứng dụng | `docker-compose.waf.yml` (Bạn B) | `curl -k https://localhost:<cổng>`; không phải trách nhiệm kiểm chứng của 3b | PR.DS-2 | 3 (ngoài 3b; ghi báo cáo) |

### Rủi ro trong sổ không cần việc mới ở 3b

| Mã | Điểm | Lý do |
|---|:-:|---|
| R-01 (phần chính) | 20 | Đã giảm bằng cấu hình hardened (429 từ lần 11, 423 từ lần 6). Phần còn lại: RL-01; chặn theo IP ở GĐ5 (Fail2ban) |
| R-03 | 16 | Đã xử lý bằng cấu hình (từ chối 4/4 mật khẩu yếu ở hardened) |
| R-06 | 9 | Đã xử lý bằng cấu hình (không có ACAO cho Origin lạ). Lưu ý: image WAF thêm `ACAO: *` chỉ trên phản hồi 403 (`05-protect-waf.md` mục 5.1.7) |
| R-09 | 9 | Giám sát thuộc GĐ4. Việc của 3b: `audit_logs` chỉ-thêm (DB-01) để giảm nguy cơ sửa log |
| R-10 | 8 | Đã xử lý ở hardened (`/api/docs` → 401) |
| R-11 | 8 | `X-Powered-By` đã ẩn ở hardened. `Server: nginx` (không số phiên bản) chấp nhận |

## 2. Rà soát mã nguồn theo từng nhóm (nêu rõ "phát hiện thêm khi rà mã")

| Nhóm | Kết luận | Bằng chứng (tệp:dòng) | Việc |
|---|---|---|---|
| **Truy vấn SQL** | **Không phát hiện lỗi injection.** Mọi giá trị người dùng đi qua tham số `$n`. Các phần được nội suy chuỗi đều là hằng số hoặc danh sách trắng: cột sắp xếp `SORT_COLUMNS[f.sort]` + `ASC/DESC` (zod `enum`), điều kiện `scopeSql` (chỉ chỉ số `$n` và nhãn cột cố định), cờ `${user.role !== 'employee'}` (chuỗi `true`/`false`), tên cột trong `UPDATE` (hằng số). `ILIKE` đã escape `%`, `_`, `\` | `ticketService.js:10-20,28,57-61,81-85,174`; `userService.js:45-62,106-116`; `adminService.js:62-79`; `commentService.js:30-37`; `dashboardService.js:10-36`; `seed.js` dùng `$n` | Không cần vá. Thêm **test hồi quy** chuỗi SQLi mẫu cho `q`/`sort`/`order` (kỳ vọng 200 hoặc 400, không lộ dữ liệu) — gộp vào nhóm test của UP-01/CFG-01 nếu còn thời gian |
| **Phân quyền** | **Đạt.** Kiểm tra tập trung ở tầng service: `scopeSql` (employee: của mình; agent: của mình / được giao / không mật thuộc phòng ban hoặc chưa giao; admin: tất cả), `getTicket` trả 404 ngoài phạm vi, bình luận nội bộ lọc theo vai trò, tải tệp đính kèm kiểm quyền qua `getTicket`, route admin dùng `adminOnly`, quy tắc theo trường khi `PATCH` (employee/agent). Khớp ma trận ở `docs/api-contract.md` mục 2; GĐ2: 106/106 yêu cầu khớp | `ticketService.js:10-20,95-100,134-168`; `commentService.js:20-47`; `attachmentService.js:67-75,121-134`; `routes/index.js:18-19,150`; `core.js:39-54` | Không cần vá. Dùng lại ma trận 106 yêu cầu làm hồi quy. Gợi ý (không bắt buộc): bổ sung test theo từng cặp (vai trò × endpoint) cho ticket mật/bình luận nội bộ/tệp/admin nếu `tests/` còn thiếu |
| **JWT** | **Một phần.** Đã có: ghim `HS256` khi xác minh (chặn `alg=none`), secret ≥ 32 ký tự, hạn ngắn ở hardened, vai trò/khóa/vô hiệu có hiệu lực ngay. **Thiếu:** vô hiệu token khi đổi/đặt lại mật khẩu; `iss`/`aud`; chốt chặn secret yếu ở production | `tokenService.js:5-22`; `config/index.js:33-34,40`; `core.js:39-48`; `authService.js:94-105,135-157` | JWT-01 (2), CFG-01 (1) |
| **Upload** | **Một phần.** Đã có: loại + đuôi khớp danh sách, **magic bytes** cho PNG/JPEG/PDF, tên lưu UUID, giới hạn dung lượng/số tệp, xóa tệp khi lỗi, tải về với `attachment` + `X-Content-Type-Options: nosniff`, kiểm quyền trước khi nhận tệp. **Thiếu:** text không bị quét thẻ mã thực thi (A-UPL2 lọt); không có sự kiện `upload_rejected`. Cũng chấp nhận: PDF/ảnh chỉ kiểm tra vài byte đầu (đa hình *polyglot* vẫn có thể) | `attachmentService.js:12-43,77-118`; `controllers/index.js:91-96`; `tests/uploads.test.js:66-95` | UP-01 (1) |
| **Rate limit & khóa** | **Một phần.** Theo IP (`express-rate-limit`) cho `/api` (120/phút) và `/auth/*` (10/phút); khóa tài khoản sau 5 lần đăng nhập sai. Đăng nhập trả cùng thông báo cho "sai email"/"sai mật khẩu" và có băm giả chống phân biệt bằng thời gian. **Thiếu:** đổi mật khẩu không tính vào khóa; `forgot-password` không giới hạn theo email. **Ghi nhận (chấp nhận):** tài khoản bị khóa trả 423 nên *phân biệt được* tài khoản tồn tại, nhưng `identify-checks` D5b và ngưỡng cảnh báo GĐ4 phụ thuộc mã 423 | `rateLimit.js`; `routes/index.js:28-45,51-58`; `authService.js:16-67,69-92,94-105` | RL-01 (2); 423 → chấp nhận (3) |
| **Thông báo lỗi** | **Đạt phần lớn.** Một `errorHandler` trung tâm; chỉ lộ chi tiết khi `VERBOSE_ERRORS=true` (baseline); hardened trả thông báo chung. **Thiếu:** `requestId` trong thân lỗi; lỗi `4xx` body-parser bị tính là 500; không có chốt chặn ở production. **Phát hiện thêm:** token đặt lại bị ghi vào log (LOG-01) | `core.js:79-111`; `authService.js:118-126`; `logger.js` (redact) | CFG-01, LOG-01 (1) |
| **Header & CORS (ứng dụng)** | **Đạt cho API ở `full`** (helmet: CSP `default-src 'none'`, `frame-ancestors 'none'`, CORP `same-site`, HSTS, nosniff…; không `X-Powered-By`); CORS chỉ cho origin cấu hình, không `credentials`, chỉ `GET/POST/PATCH/OPTIONS`; JSON giới hạn 100 kb. **Thiếu:** `Cache-Control: no-store`, `Permissions-Policy`. **Lớp trang tĩnh (Nginx) thiếu CSP** | `app.js:16-41`; `docker/nginx/security-headers.conf` | HDR-01, HDR-02 (1) |
| **PostgreSQL** | **Yếu (R-05).** Ứng dụng chạy bằng superuser chủ sở hữu schema; `audit_logs` sửa/xóa được; `migrate`/`seed` và ứng dụng dùng chung một `DATABASE_URL`; `seed.js` có `TRUNCATE` nên cần quyền sở hữu. Cổng 5432 không publish ra host (tốt); `listen_addresses='*'` chỉ trong mạng Docker | `docker-compose.yml:12-27,60`; `db/pool.js`; `db/migrate.js`; `docker-entrypoint.sh`; `migrations/001_init.sql` | DB-01 (1) |
| **Thư viện** | **Production:** backend 4 cảnh báo (1 critical, 3 high); frontend 3 (1 high, 2 moderate). Chi tiết và phương án ở bảng dưới | `docs/identify/scans/npm-audit-*-prod.json` | LIB-01 (1); LIB-02/03/04 (2/3) |

### Chi tiết thư viện (production)

| Gói | Dùng ở | Cảnh báo | Phương án | Rủi ro thay đổi | Quyết định đề xuất |
|---|---|---|---|---|---|
| `tar` (critical), `@mapbox/node-pre-gyp` (high), `bcrypt` 5.1.1 (high) | backend | Ghi/ghi đè tệp qua hardlink khi giải nén lúc **cài đặt** | `bcrypt` → 6.0.0 (không còn `tar`) | Thấp: cùng API; cần xác nhận build Docker | **Làm (LIB-01)** |
| `zod` 3.25.76 (high) | backend + frontend | Cạn bộ nhớ với tập hợp ràng buộc quá lớn | `zod` → 4.6.7 | **Cao:** đổi API lỗi (`validation.js`), frontend cần resolver mới | Chấp nhận hoặc làm nếu còn thời gian (LIB-02) |
| `react-router` / `react-router-dom` (moderate) | frontend | Open redirect qua `<Link>`/`useNavigate` | → 7.18.5 | Trung bình (v7, cần kiểm tra điều hướng) | Chấp nhận hoặc làm nếu còn thời gian (LIB-03); đã rà: không có chuyển hướng theo URL người dùng |

(Chỉ dùng cho dev/build: `vite`/`esbuild`, `jest`, `typescript-eslint`, `minimatch` — LIB-04.)

## 3. Phân nhóm ưu tiên và ước lượng

Ước lượng đã gồm viết test và chạy hồi quy sau từng việc (mục 4).

### Ưu tiên 1 — làm chắc chắn (≈ 115 phút)

| Thứ tự | ID | Việc | Thời gian |
|:-:|---|---|:-:|
| 1 | CFG-01 | `requestId` trong lỗi, ánh xạ lỗi 4xx body-parser, chốt chặn cấu hình yếu ở production | 15′ |
| 2 | HDR-01 | `Cache-Control: no-store` + `Permissions-Policy` cho API | 5′ |
| 3 | LOG-01 | Không ghi token đặt lại mật khẩu vào log (hardened) | 5′ |
| 4 | UP-01 | Quét nội dung tệp văn bản + sự kiện `upload_rejected` | 20′ |
| 5 | LIB-01 | `bcrypt` 6 (loại 3/4 cảnh báo production) + kiểm build Docker | 15′ |
| 6 | HDR-02 | CSP và header cho trang tĩnh (Nginx) + kiểm tra giao diện thật | 15′ |
| 7 | DB-01 | PostgreSQL quyền tối thiểu (`itdesk_app`, `itdesk_backup`, `audit_logs` chỉ thêm) | 40′ |
| | | **Tổng** | **115′** |

### Ưu tiên 2 — làm nếu còn thời gian

| ID | Việc | Ước lượng |
|---|---|:-:|
| JWT-01 | Vô hiệu token khi đổi/đặt lại mật khẩu (`token_version`, `iss`/`aud`) | 20′ |
| RL-01 | Đổi mật khẩu sai tính vào khóa; giới hạn `forgot-password` theo email | 15′ |
| LIB-04 | `npm audit fix` (không `--force`) cho thư viện dev | 10′ |
| NET-01 | Biến `WEB_BIND` (mặc định `127.0.0.1`) — cần xác nhận máy thử nghiệm | 10′ |
| LIB-03 | `react-router-dom` 7 | 30′ |
| LIB-02 | `zod` 4 (backend + frontend) | 70′ |

### Ưu tiên 3 — chấp nhận rủi ro còn lại, ghi vào báo cáo (kèm lý do)

| Rủi ro | Lý do chấp nhận |
|---|---|
| R-12 `zod` (nếu không làm LIB-02) | Schema không có tập hợp ràng buộc; body ≤ 100 kb (WAF ≤ 1 MB phần không phải tệp); khả năng khai thác rất thấp; nâng cấp là thay đổi lớn |
| R-15 `react-router-dom` (nếu không làm LIB-03) | Không có `navigate`/`<Link>` nhận URL từ người dùng (đã rà) |
| R-17 công cụ dev | Không nằm trong image chạy; nâng `vite` 5 → 8 là thay đổi lớn |
| R-04 TLS, HSTS | Cần kết thúc TLS ở WAF (Bạn B, NET-02); HSTS qua HTTP thuần vô nghĩa |
| R-11 `Server: nginx` | Không kèm phiên bản; mức thấp |
| Khóa tài khoản trả 423 (phân biệt tài khoản tồn tại/đang bị khóa) | Cần cho ngưỡng cảnh báo GĐ4 và `identify-checks` D5b; đã có giới hạn tần suất |
| Token lưu `sessionStorage` ở frontend | Giảm bề mặt so với `localStorage`; Markdown đã lọc (`react-markdown` + `rehype-sanitize`); thay bằng cookie `HttpOnly` là thay đổi kiến trúc lớn |
| PDF/ảnh chỉ kiểm tra vài byte đầu (polyglot) | Tệp luôn tải về dạng `attachment` + `nosniff`; không có quét mã độc (ngoài phạm vi lab) |

## 4. Thứ tự thực hiện và kiểm tra hồi quy

**Nguyên tắc:** làm lần lượt theo bảng ưu tiên 1; sau **mỗi** việc chạy đủ 3 bước hồi quy; việc nào làm hỏng thì hoàn tác và ghi lại "chưa xử lý được". **Không đổi tên sự kiện/định dạng log hiện có** (Bạn B đang dùng); chỉ **thêm**: `upload_rejected` (UP-01), (nếu làm) `token_revoked` (JWT-01) — ghi vào `docs/protect/README.md`.

| Bước | Lệnh (Git Bash, thư mục gốc repo) | Kỳ vọng |
|---|---|---|
| 0 | `git tag before-3b` (**bạn tự chạy**) | Mốc "trước khi vá" |
| 1 — test backend | `docker start itdesk-pg` (container Postgres dành cho test, cổng 5432, hiện đang `Exited`; `README` backend dòng 36) rồi `cd backend && npm test` | **Số test pass bằng hoặc hơn** lần trước (`docs/quality-report.md`: 46/46); không test mới nào fail |
| 2 — chức năng qua WAF | `docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d --build api` rồi `node docker/waf/tests/functional.mjs after-3b-<mã việc>` (đợi hơn 1 phút giữa các lần vì `/auth/*` giới hạn 10 lần/phút) | **26/26** ca hợp lệ, 0 chặn nhầm |
| 3 — ma trận phân quyền | `node docker/scripts/identify-checks.mjs ../../protect/raw/after-3b/hardened http://localhost:8080` | 106/106 khớp ma trận, **không ca Fail mới**. **Lưu ý:** tham số thứ nhất quyết định thư mục ghi kết quả; truyền như trên để **không đè** bằng chứng "trước" ở `docs/identify/scans/hardened/` |
| Bổ sung | `node docker/waf/tests/detection.mjs after-3b-<mã việc>` (và `--only A-UPL2`) | 19 ModSecurity chặn, 1 Nginx từ chối; `A-UPL2` không còn 201 sau UP-01 |

**Sao lưu bằng chứng "trước" trước khi bắt đầu:** các thư mục `docs/identify/scans/baseline` và `hardened` đã có sẵn; không ghi vào đó trong 3b.

## 5. Điểm chưa chắc — cần bạn xác nhận

1. **DB-01 — số vai trò:** đề xuất **không** tạo `itdesk_migrate` riêng. Vai trò bootstrap hiện có (`POSTGRES_USER`, sở hữu bảng) giữ vai trò migrate/seed/khởi tạo vai trò; api dùng `itdesk_app`; `itdesk_backup` chỉ đọc. Prompt gốc nêu `itdesk_migrate` — bạn muốn tạo riêng (phải đổi chủ sở hữu bảng trên volume đã có) hay chấp nhận cách trên?
2. **DB-01 — cách tạo vai trò:** vì volume Postgres đã có dữ liệu, script `initdb` sẽ **không** chạy lại; đề xuất tạo vai trò idempotent trong `docker-entrypoint.sh` (cần dựng lại image api). Chấp nhận?
3. **Ưu tiên JWT-01 và RL-01:** hiện xếp "nếu còn thời gian" vì vai trò/khóa/vô hiệu đã có hiệu lực ngay và kẻ tấn công cần token hợp lệ. Prompt 3b-2 liệt JWT là hạng mục chính — bạn muốn chuyển lên ưu tiên 1 không (tổng sẽ thành ≈ 150 phút, vượt giới hạn 2 giờ)?
4. **LOG-01:** bật `MAIL_MOCK_LOG_LINK=true` ở baseline để vẫn demo luồng quên mật khẩu bằng cách đọc log, tắt ở hardened. Đồng ý?
5. **NET-01 (R-08):** máy thử nghiệm tấn công của nhóm là **máy host** hay **máy ảo Kali**? Nếu là Kali thì không thể ràng buộc `127.0.0.1`.
6. **HDR-02:** CSP cần băm `sha256` cho script nội tuyến của `index.html` (hiện 1 script) và `'unsafe-inline'` cho style. Nếu chấp nhận `'unsafe-inline'` cho style thì ổn; nếu muốn chặt hơn thì phải sửa frontend (ngoài phạm vi 3b). Chấp nhận mức đã đề xuất?
7. **Tệp env:** `.env.baseline`/`.env.hardened` bị `.gitignore` (mẫu `.env.*`), nên các biến mới (mật khẩu `itdesk_app`/`itdesk_backup`, `MAIL_MOCK_LOG_LINK`) sẽ chỉ nằm ở `.env.example` khi push; Bạn B phải cập nhật tệp env cục bộ. Cần báo bạn B khi xong.
8. **Số test backend hiện tại:** `quality-report.md` ghi 46/46, nhưng chưa chạy lại hôm nay (cần khởi động `itdesk-pg`). Mình sẽ lấy con số thật ở đầu Prompt 3b-2.

## 6. Phụ lục — tính nhất quán với Bạn B (GĐ4/GĐ5)

Sự kiện log hiện có **giữ nguyên tên và định dạng**: `login_success`, `login_failed`, `account_locked`, `user_unlocked`, `forbidden_access`, `confidential_ticket_viewed`, `password_changed`, `attachment_uploaded`, `rate_limited` (chỉ log JSON), `role_changed`, `ticket_*`, `comment_created`, `attachment_downloaded`, `password_reset_requested`, `password_reset`, `user_created/activated/deactivated`, `user_department_changed`, `department_created`, `category_created`.
Sẽ **thêm**: `upload_rejected` (UP-01). Tùy chọn: `token_revoked` (JWT-01), `login_failed` với `reason: 'bad_current_password'` (RL-01, vẫn là sự kiện cũ).
Thay đổi cấu hình cần báo Bạn B: URL DB riêng cho api (`DATABASE_URL` dùng `itdesk_app`), biến `MAIL_MOCK_LOG_LINK`, header mới ở trang tĩnh (có thể ảnh hưởng nếu Fail2ban/Detect đọc log Nginx — không đổi định dạng log).

## 7. Quyết định đã duyệt và kết quả thực hiện (Prompt 3b-2, 16/11/2026)

### 7.1 Quyết định đã duyệt

| # | Nội dung | Quyết định | Lý do |
|---|---|---|---|
| 1 | DB-01: số vai trò | **Không tạo `itdesk_migrate`.** Vai trò bootstrap `itdesk` chỉ dùng cho migrate/seed/tạo vai trò lúc khởi tạo; ứng dụng dùng `itdesk_app`; thêm `itdesk_backup` chỉ đọc cho GĐ6 | Đổi chủ sở hữu bảng trên volume có sẵn rủi ro cao, lợi ích bảo mật gần như bằng 0 vì bootstrap không chạy trong tiến trình server. `docker-entrypoint.sh` gỡ `MIGRATE_DATABASE_URL` khỏi tiến trình server nên server không bao giờ cầm thông tin bootstrap. `reset-db.sh` đã kiểm tra vẫn chạy |
| 2 | RL-01 và JWT-01 | RL-01 lên **ưu tiên 1**; JWT-01 là việc số 1 của nhóm "nếu còn thời gian" và **đã làm xong** (nên Bạn B không cần bước buộc đăng xuất trong playbook; xem `docs/protect/README.md`) | — |
| 3 | LOG-01 | `MAIL_MOCK_LOG_LINK=true` ở baseline, `false` ở hardened | Baseline cần ghi liên kết để demo luồng quên mật khẩu |
| 4 | NET-01 | Không dùng Kali; thử nghiệm từ máy host và container trong mạng Docker. `WEB_BIND`: `127.0.0.1` ở hardened, `0.0.0.0` ở baseline, áp dụng cho cả `docker-compose.yml` và `docker-compose.waf.yml`; mặc định `0.0.0.0` nên không đổi hành vi nơi khác | Đã kiểm tra: container vẫn truy cập được `host.docker.internal:8080` và `waf:8080` sau khi ràng buộc, nên quét ZAP "sau" dùng được cả hai đích (ghi lại cho 3b-3) |
| 5 | LIB-02 (`zod` 4), LIB-03 (`react-router-dom` 7) | **Chấp nhận rủi ro còn lại** | Xem 7.3 |
| 6 | LIB-01 | Sau khi nâng `bcrypt`, chạy test đăng nhập bằng hash đã có sẵn | Đã làm: test dùng hash do bcrypt 5.1.1 tạo; đăng nhập 3 vai trò bằng hash `$2b$12$` có sẵn trong DB sau khi dựng lại image với bcrypt 6.0.0 |
| 7 | Điểm chưa chắc còn lại (mục 5, câu 6–8) | Chọn phương án đề xuất | CSP: chấp nhận `style-src 'unsafe-inline'` (thư viện biểu đồ/UI chèn thuộc tính `style`; script nội tuyến vẫn bị chặn trừ 1 script xác định bằng hash; sửa frontend nằm ngoài 3b). Tệp env: `.env.baseline/.env.hardened` bị `.gitignore` nên biến mới được ghi vào `.env.example` và Bạn B tự thêm vào bản cục bộ. Số test backend: 46/46 chạy lại ngày 16/11 trước khi vá |

### 7.2 Kết quả từng hạng mục

| ID | Kết quả | Ghi chú |
|---|---|---|
| CFG-01 | **Làm xong** | `requestId` trong thân lỗi; lỗi 4xx của body-parser trả 4xx thay vì 500; production từ chối khởi động nếu secret yếu, `VERBOSE_ERRORS=true`, CORS `*` hoặc kết nối DB bằng superuser |
| HDR-01 | **Làm xong** | `Cache-Control: no-store`, `Permissions-Policy` cho API (`SECURITY_HEADERS=full`) |
| LOG-01 | **Làm xong** | Token đặt lại không còn trong log ở hardened |
| UP-01 | **Làm xong** | `A-UPL2` giờ nhận **415 do ứng dụng từ chối** (trước: 201); sự kiện mới `upload_rejected` |
| RL-01 | **Làm xong** | Đổi mật khẩu sai tính vào bộ đếm khóa (423); quên mật khẩu giới hạn 3 lần/15 phút/email, chỉ token mới nhất còn hiệu lực |
| LIB-01 | **Làm xong** | `bcrypt` 5.1.1 → 6.0.0; `npm audit --omit=dev` backend **4 → 1** (chỉ còn `zod`, đã chấp nhận); không còn `tar`/`node-pre-gyp`; build image Docker thành công |
| HDR-02 | **Làm xong (phần HSTS chưa)** | CSP chặt, Permissions-Policy, COOP, CORP trên trang tĩnh; đã mở giao diện thật (đăng nhập, dashboard, danh sách ticket, chế độ tối) và Console không có lỗi CSP. HSTS chưa bật vì chưa có TLS (R-04, NET-02) |
| DB-01 | **Làm xong** | `itdesk_app` (DML tối thiểu, `audit_logs` chỉ thêm), `itdesk_backup` (chỉ đọc); server chạy bằng `itdesk_app`; chứng minh bằng truy vấn quyền thật (`DELETE`/`UPDATE audit_logs`, `CREATE TABLE`, `DROP TABLE`, `schema_migrations` đều bị từ chối); `reset-db.sh` vẫn chạy |
| JWT-01 | **Làm xong** | `token_version` (migration `002`), claim `tv`, `iss`/`aud`; đổi/đặt lại mật khẩu vô hiệu token cũ; sự kiện `token_revoked`. Tác động: token cấp trước bản vá (không có `iss`/`aud`) bị từ chối, người dùng phải đăng nhập lại một lần |
| NET-01 | **Làm xong** | `WEB_BIND`; hardened: `127.0.0.1:8080` |
| LIB-02 | **Chấp nhận** | Xem 7.3 |
| LIB-03 | **Chấp nhận** | Xem 7.3 |
| LIB-04 | **Chưa làm** | `npm audit fix` không giải quyết phần lớn cảnh báo dev (gợi ý hạ `jest` về 25, ngược chiều); chỉ ảnh hưởng máy phát triển; ưu tiên thấp |
| NET-02 | **Chưa làm (ngoài phạm vi 3b)** | TLS ở WAF thuộc Bạn B; ghi vào rủi ro còn lại (R-04) |

### 7.3 Rủi ro còn lại được chấp nhận (điểm tạm tính, sẽ tính lại ở 3b-3 theo thang của `risk-register.md`)

| Rủi ro | Điểm trước | Điểm còn lại (tạm tính) | Lý do |
|---|:-:|:-:|---|
| R-12 `zod` 3.25.76 (high) | 6 (L2×I3) | **3** (L1×I3) | Schema của ITDesk không có mảng/tập hợp ràng buộc (điều kiện để khai thác); body JSON ≤ 100 kb, WAF giới hạn phần không phải tệp ≤ 1 MB. Nâng `zod` 4 là thay đổi lớn (viết lại `utils/validation.js`, frontend cần `@hookform/resolvers` ≥ 5) nên rủi ro hồi quy lớn hơn lợi ích |
| R-15 `react-router-dom` 6.26 (moderate) | 4 (L2×I2) | **2** (L1×I2) | Đã rà frontend: mọi `navigate`/`<Link>` dùng đường dẫn nội bộ hoặc `location.state.from` do ứng dụng tự tạo (`Guards.tsx`), không nhận URL từ người dùng |
| R-17 công cụ dev | 2 | 2 | Không nằm trong image chạy (LIB-04 chưa làm) |
| R-04 TLS/HSTS | 12 | 12 | Cần TLS ở WAF (NET-02) |

### 7.4 Kết quả kiểm tra hồi quy (chạy thật 16/11/2026)

| Kiểm tra | Trước vá | Sau vá |
|---|---|---|
| `npm test` (backend) | 46/46 | **68/68** (22 test mới ở `tests/hardening.test.js`); `npm run lint` sạch |
| WAF functional (qua WAF, ứng dụng chạy bằng `itdesk_app`) | 26/26 | **26/26**, 0 chặn nhầm (`docs/protect/raw/after-3b-lan1-functional.json`) |
| WAF detection (21 ca) | 19 ModSecurity + 1 Nginx + 1 lọt (`A-UPL2` → 201) | 19 ModSecurity + 1 Nginx + **1 ứng dụng từ chối (`A-UPL2` → 415)** + 0 lọt (`docs/protect/raw/after-3b-lan2-detection.json`) |
| `identify-checks` hardened (ma trận phân quyền, 106 yêu cầu) | D6 Pass | **D6 Pass, 0 sai lệch**; tổng 14 Pass / 4 Fail như GĐ2 (D1a cải thiện 3/5 → 4/5 header; D1c, D4a, D10 giữ nguyên, xem `manual-checks.md` chú thích b, d) (`docs/protect/raw/after-3b/hardened/`) |

### 7.5 Bổ sung sau rà soát (16/11/2026)

**(1) Mẫu `A-UPL2` đổi sang nội dung vô hại.** Mẫu cũ chứa `shell_exec($_GET["c"])` (chuỗi webshell, trình diệt virus có thể cách ly tệp). Mẫu mới trong `docker/waf/tests/detection.mjs`: `<?php /* ITDESK TEST PAYLOAD */ ?>` (34 byte). Chạy lại `node docker/waf/tests/detection.mjs after-3b-upl2 --only A-UPL2`: **HTTP 415, qua WAF (score=0, không có Rule ID), ứng dụng từ chối**. Xác nhận lý do là nội dung chứ không phải lỗi khác: `audit_logs` có `upload_rejected` với `{"reason":"executable_content","mime":"text/plain","size":34}` (đuôi `.txt` và MIME hợp lệ nên không thể là `type_or_extension`; kích thước 34 byte nên không phải `too_large`). Test đơn vị `Upload (UP-01)` cũng dùng chuỗi này. Lưu ý: kết quả thô `after-3b-lan2-detection.json` chạy bằng mẫu cũ; kết luận (415) không đổi nhưng nếu cần nhất quán thì chạy lại cả bộ 21 ca.

**(2) Bằng chứng từng mục** (`✔` = có test/kết quả chạy thật):

| Mục | Trạng thái | Bằng chứng |
|---|---|---|
| Ghim thuật toán JWT | ✔ | `tokenService.js`: `algorithms: ['HS256']`, kiểm `iss`/`aud`; test `hardening.test.js` "token thiếu iss/aud, sai `tv`, hoặc `alg=none` đều bị từ chối" |
| Thời hạn JWT ngắn ở hardened | ✔ (cấu hình) | `.env.hardened` `JWT_EXPIRES_IN=30m` (baseline 30d); container api hardened báo `30m`. **Chưa có test tự động** kiểm thời hạn token hết hạn |
| `Content-Disposition`, `nosniff` khi tải tệp | ✔ | `uploads.test.js` "chủ ticket và agent tải về được…": kiểm `x-content-type-options: nosniff` và `content-disposition` chứa `attachment` |
| Thông báo đăng nhập sai chung chung | ✔ (kiểm tay) | Chạy thật: email không tồn tại và email có thật + sai mật khẩu đều trả `401 UNAUTHENTICATED "Email hoặc mật khẩu không đúng."`. **Chưa có test tự động** so sánh hai trường hợp |
| Giới hạn theo IP | ✔ (kiểm tay) | Chạy thật qua WAF: 12 lần `/auth/login` liên tiếp → `401×5` rồi `429` (cửa sổ 10/phút/IP). **Chưa có test Jest** cho 429 (test chạy `RATE_LIMIT_ENABLED=false`) |
| CORS theo origin cấu hình | ✔ (kiểm tay) | Hardened: `Origin: http://localhost:5173` → có `Access-Control-Allow-Origin`; `Origin: http://evil.example` → không có. Production + `CORS_ORIGINS=*` bị từ chối khởi động (test cấu hình). **Chưa có test Jest** cho phản hồi CORS. Còn `Access-Control-Allow-Headers: *` luôn có (rủi ro thấp, **chưa làm**) |
| Validate schema đầu vào | ✔ | zod ở `core.js`/routes; test `auth.test.js` "body sai trả 400 VALIDATION_ERROR kèm details", `tickets.test.js` "dữ liệu sai trả 400", "giá trị ngoài danh sách trắng trả 400" |
| Thu hồi `CREATE` trên schema `public` | ✔ | `roles.js` `REVOKE ALL ON SCHEMA public FROM PUBLIC`; test "ứng dụng KHÔNG … DDL": `CREATE TABLE`, `DROP`, `ALTER`, `CREATE ROLE` đều SQLSTATE `42501` |

**(3) Thay đổi log (chỉ thêm, không đổi tên sự kiện cũ):**

| Sự kiện | Thay đổi | Nơi ghi |
|---|---|---|
| `login_failed` | Trường `reason` đã có sẵn (`unknown_email`, `locked`, `inactive`, `bad_password`); **thêm giá trị mới** `bad_current_password` (đổi mật khẩu với mật khẩu hiện tại sai). Đổi mật khẩu sai nay tính vào bộ đếm khóa | `audit_logs` |
| `rate_limited` | **Đính chính:** giới hạn theo IP (`rateLimit.js`) **vẫn chỉ ghi log JSON** (`event: rate_limited`, `ip`, `path`), không đổi. **Thêm một nguồn mới ghi vào `audit_logs`** khi quên mật khẩu vượt 3 lần/15 phút/email: `metadata.scope = 'forgot_password_email'`, `actor_id`/`entity_id` là user bị nhắm, `ip` là IP người gọi. Phản hồi vẫn là 200 chung chung | `audit_logs` (mới) + log JSON (cũ) |
| `upload_rejected` | Mới (`reason`: `type_or_extension`, `too_large`, `executable_content`, `content_mismatch`) | `audit_logs` |
| `token_revoked` | Mới (`reason`: `password_changed`, `password_reset`) | `audit_logs` |
| `account_locked` | Nay cũng phát sinh từ đổi mật khẩu sai nhiều lần (trước chỉ từ đăng nhập) | `audit_logs` |

**Ảnh hưởng tới quy tắc R1–R7 của Bạn B:** không tìm thấy định nghĩa R1–R7 trong repo này (chưa có mã GĐ4, nhánh duy nhất là `main`), nên **không thể xác nhận**; chỉ đánh giá theo loại tác động: (a) không có sự kiện nào bị đổi tên/xóa, định dạng cũ giữ nguyên; (b) quy tắc đếm `login_failed` theo IP sẽ **tăng** thêm khi có `reason: bad_current_password`: nếu muốn chỉ đếm đăng nhập thật thì lọc theo `reason`; (c) quy tắc đọc `rate_limited` từ **audit_logs** sẽ thấy bản ghi mới có `scope` thay vì `path`; quy tắc đọc log JSON không bị ảnh hưởng; (d) `account_locked` có thể đến từ luồng đổi mật khẩu. **Việc cần làm:** gửi Bạn B bảng này để đối chiếu với R1–R7.

### 7.6 Phát hiện khi quét lại ở 3b-3 (17/11/2026, chỉ ghi nhận, không sửa mã)

| # | Phát hiện | Tác động | Xử lý |
|---|---|---|---|
| 1 | `identify-checks.mjs` mục D9 (đổi mật khẩu thử của `employee10`) **không còn tự khôi phục ở baseline**: đổi mật khẩu thành công thì token cũ bị vô hiệu (JWT-01), bước khôi phục nhận 401, script ghi "CHƯA khôi phục được mật khẩu employee10" | Chỉ ảnh hưởng baseline (hardened từ chối mật khẩu yếu nên không đổi). Lần chạy 17/11: mật khẩu `employee10` đã được khôi phục bằng SQL sau khi chạy | Sửa script GĐ2 (đăng nhập lại bằng mật khẩu mới để lấy token trước khi khôi phục) nếu cần chạy lại ở baseline; hiện chỉ ghi nhận |
| 2 | `npm audit` backend toàn bộ giảm 10 → 1 (không chỉ phần production 4 → 1): các cảnh báo `jest`/`deepmerge` cũng không còn sau khi cập nhật khóa phụ thuộc | LIB-04 phần backend không còn cảnh báo; phần frontend (vite, esbuild, typescript-eslint, minimatch) giữ nguyên | LIB-04 vẫn ghi "chưa làm" cho frontend dev |
| 3 | ZAP web: cảnh báo "CSP Header Not Set" (Medium) được thay bằng "CSP: style-src unsafe-inline" (Medium) | Đúng như đã chấp nhận ở mục 7.1 (quyết định 7) | Ghi vào rủi ro còn lại (R-07) |

Kết quả quét 17/11 và so sánh: `docs/protect/before-after.md`; dữ liệu thô: `docs/protect/raw/after-3b/`.

### 7.7 Phát hiện khi làm GĐ4 (17/11/2026, chỉ ghi nhận)

| # | Phát hiện | Tác động | Đề xuất |
|---|---|---|---|
| 1 | Audit log ModSecurity (`MODSEC_AUDIT_LOG_PARTS: ABIJDEFHZ`) ghi **toàn bộ header của yêu cầu, gồm `Authorization: Bearer <JWT>`** | Ai đọc được `/var/log/modsecurity/audit/audit.json` (volume `itdesk_waf_logs`) lấy được token còn hạn (30 phút ở hardened; thu hồi khi đổi/đặt lại mật khẩu). Bộ phát hiện GĐ4 không sao chép header vào cảnh báo (có kiểm thử) | GĐ5/hardening WAF (Bạn B): che trường `Authorization` khi ghi log hoặc bỏ phần header khỏi log nếu không cần; hạn chế quyền đọc volume |

