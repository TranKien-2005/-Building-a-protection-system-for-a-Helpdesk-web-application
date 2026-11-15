# Chương 4. Nhận diện (Identify)

> Bản nháp. Số liệu lấy từ `docs/identify/` (kiểm kê, phân loại, quét và kiểm tra ngày 15/11/2026). Mọi thử nghiệm chỉ chạy trong lab trên máy của nhóm, dữ liệu là dữ liệu giả.

## 4.1 Mục tiêu và phạm vi

Chức năng Identify của NIST CSF 1.1 giúp tổ chức hiểu hệ thống mình đang có, dữ liệu nào quan trọng và rủi ro nào đang tồn tại, từ đó quyết định thứ tự bảo vệ. Chương này thực hiện các mục ID.AM-1, ID.AM-2 (kiểm kê tài sản phần cứng, phần mềm, dịch vụ), ID.AM-5 (phân loại và xếp ưu tiên theo mức quan trọng), ID.RA-1 (nhận diện lỗ hổng) và ID.RA-5 (xác định và xếp hạng rủi ro).

Phạm vi là hệ thống ITDesk gồm ba container (Nginx phục vụ React, API Node.js/Express, PostgreSQL 16) chạy bằng Docker Compose trên một máy duy nhất. Hệ thống được đánh giá ở hai chế độ dùng cùng mã nguồn: **baseline** (cấu hình dễ dãi, mốc trước khi bảo vệ) và **hardened** (cấu hình đã siết). Giai đoạn này chỉ quan sát và ghi nhận, không sửa mã hay nâng cấp thư viện; việc xử lý thuộc chương Protect.

## 4.2 Kiểm kê tài sản (ID.AM-1, ID.AM-2)

Tài sản được kiểm kê từ `docker-compose.yml`, các Dockerfile, `package.json` và từ hệ thống đang chạy; chi tiết trong `docs/identify/asset-inventory.md` (43 mã tài sản A-01…A-43). Tóm tắt:

| Nhóm | Nội dung chính |
|---|---|
| Hạ tầng | Máy Windows 11 chạy Docker Engine 29.7.2; mạng bridge `itdesk_default` (172.19.0.0/16) |
| Container | `itdesk-web-1` (nginx 1.27.5, Alpine 3.21), `itdesk-api-1` (Node.js 20.20.2, Debian 12), `itdesk-db-1` (PostgreSQL 16.15) |
| Cổng | Chỉ 8080/tcp (Nginx) mở ra máy host; 4000 (API) và 5432 (DB) chỉ truy cập được trong mạng Docker |
| Dữ liệu | Volume `itdesk_pgdata` (~48 MB), `itdesk_uploads`, `itdesk_logs`; 14 người dùng (1 admin, 3 agent, 10 employee), 62 ticket (6 ticket mật), 179 bình luận, 6 tệp đính kèm |
| Thư viện chính | express 4.22.3, jsonwebtoken 9.0.3, bcrypt 5.1.1, multer 2.5.0, helmet 7.2.0, zod 3.25.76, React 18.3.1 |
| Bí mật | Khóa JWT, mật khẩu DB, mật khẩu seed nằm trong tệp env theo chế độ; không ghi giá trị trong tài liệu |

[Hình 4.1: Ảnh chụp terminal `docker compose ps` cho thấy ba container `healthy` và cột PORTS chỉ có `0.0.0.0:8080->8080/tcp`. **Bạn cần chụp:** chạy lệnh ở thư mục gốc dự án khi hệ thống đang chạy.]

## 4.3 Phân loại và ưu tiên tài sản (ID.AM-5)

Dữ liệu được phân thành ba mức (Công khai, Nội bộ, Nhạy cảm) và mỗi tài sản được chấm Bảo mật–Toàn vẹn–Sẵn sàng (C-I-A) theo thang 1–3 (`docs/identify/data-classification.md`). Các dữ liệu **Nhạy cảm** gồm ticket mật, bình luận nội bộ, thông tin người dùng, mật khẩu băm, token đặt lại mật khẩu, audit log và các bí mật cấu hình. Thứ tự ưu tiên bảo vệ rút ra từ tổng điểm C+I+A:

| Hạng | Tài sản | Điểm |
|---|---|---|
| 1 | CSDL PostgreSQL và volume `pgdata` | 9 |
| 2 | API Node.js (xác thực, phân quyền, nghiệp vụ) | 9 |
| 3 | Khóa JWT, mật khẩu băm, tài khoản admin | 8–9 |
| 4 | Ticket mật và thông tin người dùng | 8–9 |
| 5 | Điểm vào Nginx, cổng 8080 | 7–8 |
| 6 | Audit log, log ứng dụng | 7 |
| 7 | Tệp đính kèm | 7 |
| 8 | Thư viện bên thứ ba | 7 |

## 4.4 Phương pháp đánh giá

**Nhóm điểm yếu cần đánh giá.** Dự án dùng OWASP Top 10 (2021) làm khung: chín nhóm áp dụng cho ITDesk (A01–A09), riêng A10 (SSRF) không áp dụng vì ứng dụng chưa có chức năng gọi URL do người dùng cung cấp (`docs/identify/owasp-categories.md`).

**Công cụ và quy trình.**

| Công cụ | Mục đích | Phiên bản |
|---|---|---|
| Nmap | Cổng mở, phiên bản dịch vụ, banner: quét từ ngoài (qua máy host) và từ trong mạng Docker | 7.98 |
| OWASP ZAP | Quét thụ động trang web (baseline) và quét API theo OpenAPI (20 đường dẫn, chưa đăng nhập) | 2.17.0 |
| `npm audit` | Lỗ hổng thư viện, tách phần production và phần chỉ dùng lúc phát triển/cài đặt | npm 10.9.3 |
| Script `identify-checks.mjs` | 10 nhóm kiểm tra cấu hình và phân quyền (header, CORS, lỗi, Swagger, rate limit, khóa tài khoản, ma trận phân quyền 106 yêu cầu, JWT, upload, mật khẩu, ghi log) | — |

Quy trình: hoàn tất baseline, dừng hệ thống, khởi động lại hardened với volume sạch và lặp lại các bước. Các lệnh và thời điểm được ghi ở `docs/identify/scans/README.md` để chạy lại.

**Thang điểm rủi ro.** Điểm rủi ro = Khả năng (1–5) × Tác động (1–5); tác động dựa trên C-I-A của tài sản. Mức: 1–5 Thấp, 6–12 Trung bình, 13–19 Cao, 20–25 Nghiêm trọng.

## 4.5 Kết quả đánh giá lỗ hổng (ID.RA-1)

**Nmap.** Từ máy host chỉ thấy cổng 8080 mở (nginx); cổng 4000 đóng. Trong mạng Docker, API (4000) và PostgreSQL (5432) mở, ở baseline Nmap nhận diện API là "Node.js Express framework" do banner `X-Powered-By`, còn ở hardened không còn nhận diện được. Kết quả: `scans/*/nmap-*.txt`.

[Hình 4.2: Kết quả Nmap từ ngoài vào (`nmap-external.txt`) và từ trong mạng Docker (`nmap-internal.txt`). **Bạn cần chụp:** mở hai tệp trong `docs/identify/scans/baseline/`, chụp phần bảng cổng; có thể đặt cạnh bản hardened.]

**OWASP ZAP.** Không có cảnh báo mức High ở cả hai chế độ.

| Quét | Chế độ | High | Medium | Low | Info |
|---|---|:-:|:-:|:-:|:-:|
| Web (baseline thụ động) | Baseline | 0 | 1 | 4 | 3 |
| Web (baseline thụ động) | Hardened | 0 | 1 | 4 | 3 |
| API (theo OpenAPI) | Baseline | 0 | 0 | 4 | 3 |
| API (theo OpenAPI) | Hardened | 0 | 0 | 2 | 3 |

(Số liệu là số *loại* cảnh báo.) Cảnh báo Medium duy nhất là thiếu Content-Security-Policy trên trang web. Ở API baseline, ZAP còn báo lộ `X-Powered-By` và thiếu `X-Content-Type-Options`. Vì ZAP API chạy khi chưa đăng nhập, phần lớn endpoint trả 401 nên kết quả không bao phủ lỗi sau xác thực.

[Hình 4.3: Báo cáo ZAP bản HTML (`zap-baseline.html` và `zap-api.html`), phần tóm tắt theo mức cảnh báo. **Bạn cần chụp:** mở tệp HTML trong trình duyệt, chụp bảng "Summary of Alerts" của baseline và của hardened.]

**npm audit.** Vì cùng `package-lock.json`, hai chế độ có cùng kết quả.

| Phạm vi | Tổng | Critical | High | Moderate | Low | Riêng production |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Back-end | 10 | 1 | 3 | 0 | 6 | 4 (1 critical, 3 high) |
| Front-end | 12 | 0 | 2 | 10 | 0 | 3 (1 high, 2 moderate) |

Trong phần production: `zod` (high, cạn bộ nhớ khi kiểm tra tập hợp quá lớn), chuỗi `bcrypt → @mapbox/node-pre-gyp → tar` (critical/high, chỉ ảnh hưởng lúc cài đặt gói), `react-router-dom` (moderate, open redirect). Phần còn lại thuộc công cụ phát triển (jest, typescript-eslint, vite/esbuild).

[Hình 4.4: Kết quả `npm audit` của back-end và front-end. **Bạn cần chụp:** chạy `npm audit` trong `backend/` và `frontend/`, chụp phần tóm tắt cuối.]

**Kiểm tra cấu hình và phân quyền.** Ở baseline: không có rate limit và không khóa tài khoản, JWT hạn 30 ngày, CORS phản hồi Origin lạ, Swagger công khai, mật khẩu yếu được chấp nhận, header bảo mật API không có. Ở cả hai chế độ: phân quyền đúng (106/106 yêu cầu khớp ma trận, kể cả ticket mật và `/api/admin/*`), upload từ chối loại tệp lạ và lưu tên ngẫu nhiên, mật khẩu băm bcrypt. Tổng hợp: baseline 8 Pass/9 Fail/1 Info; hardened 14 Pass/4 Fail (hai trong bốn Fail là do giới hạn của script, xem `manual-checks.md`). Kiểm tra cũng ghi nhận role DB của ứng dụng là superuser ở cả hai chế độ.

[Hình 4.5: Chuỗi mã trả về khi đăng nhập sai liên tiếp ở baseline (toàn 401) và hardened (401…423…429). **Bạn cần chụp:** mở `scans/baseline/checks.json` và `scans/hardened/checks.json`, chụp mục D5a/D5b; hoặc chạy script và chụp đầu ra terminal.]

## 4.6 Phân tích và xếp hạng rủi ro (ID.RA-5)

Các phát hiện của baseline được gộp, loại trùng và chấm điểm thành 17 rủi ro (`docs/identify/risk-register.md`): 1 Nghiêm trọng, 2 Cao, 11 Trung bình, 3 Thấp.

| Mã | Rủi ro | L×I | Mức |
|---|---|:-:|---|
| R-01 | Không giới hạn tần suất/khóa tài khoản, dò mật khẩu không bị cản | 5×4 = 20 | Nghiêm trọng |
| R-02 | JWT hạn 30 ngày | 4×4 = 16 | Cao |
| R-03 | Chính sách mật khẩu yếu | 4×4 = 16 | Cao |
| R-04 | Không TLS/HSTS | 3×4 = 12 | Trung bình |
| R-05 | Role DB là superuser | 2×5 = 10 | Trung bình |

[Hình 4.6: Ma trận nhiệt 5×5 của sổ đăng ký rủi ro. **Bạn cần chụp:** mở `risk-register.md` (mục 2) bằng trình xem Markdown và chụp bảng ma trận nhiệt; hoặc tự tô màu theo mức để dễ đọc.]

Các rủi ro còn lại và đề xuất cho Giai đoạn 3 được nhóm theo biện pháp: cần WAF, cần chỉnh cấu hình, cần vá code/hạ tầng, cần nâng cấp thư viện (xem `risk-register.md` mục 3).

## 4.7 So sánh baseline và hardened

| Hạng mục | Baseline | Hardened |
|---|---|---|
| Header bảo mật API | 0/5 | 5/5 |
| CORS với Origin lạ | Cho phép | Không cho phép |
| Swagger | Công khai (200) | Đóng (401) |
| Rate limit / khóa tài khoản | Không / không | 429 từ lần 11 / 423 từ lần 6 |
| Hạn JWT | 30 ngày | 30 phút |
| Mật khẩu yếu | Chấp nhận | Từ chối |
| Cảnh báo ZAP API (Low) | 4 loại | 2 loại |
| Phân quyền | 106/106 đúng | 106/106 đúng |
| Header trang web (CSP, HSTS) | Thiếu | Thiếu |
| `npm audit` | 10 + 12 | Như nhau |
| Role DB superuser | Có | Có |

Cấu hình hardened loại bỏ các rủi ro dạng cấu hình dễ dãi (R-01, R-02, R-03, R-06, R-10, R-14) nhưng không đụng tới lỗ hổng thư viện, lớp tĩnh của Nginx, TLS và quyền DB. Những mục này là đầu vào cho Giai đoạn 3 (WAF và vá code). Chi tiết trong `docs/identify/comparison.md`.

[Hình 4.7: Hai ảnh đặt cạnh nhau `http://localhost:8080/api/docs/` ở baseline (Swagger mở) và ở hardened (bị đóng). **Bạn cần chụp:** chạy từng chế độ (`docker compose --env-file backend/.env.baseline up -d` rồi `env.hardened`), mở URL trong trình duyệt và chụp; thêm tab Network thấy `X-Powered-By` ở baseline.]

## 4.8 Kết luận và chuyển tiếp sang Protect

Hệ thống ITDesk có nền tảng tốt về phân quyền, upload và lưu mật khẩu, nhưng ở trạng thái baseline tồn tại các điểm yếu về xác thực (không khóa tài khoản, JWT quá dài, mật khẩu yếu) và cấu hình. Một cấu hình hardened xử lý được phần lớn nhóm này, song vẫn còn bốn nhóm cần Protect: (1) lớp HTTP (TLS, CSP/HSTS, banner) — phù hợp với WAF; (2) quyền tối thiểu cho role DB; (3) nâng cấp thư viện `zod`, `bcrypt`, `react-router-dom`; (4) giám sát và cảnh báo, chuyển cho Detect. Ở Giai đoạn 3 nhóm sẽ chạy lại bộ kiểm tra D1–D10 để lập bảng trước/sau.

### Bảng ánh xạ NIST CSF 1.1

| Mục NIST | Việc đã làm | Bằng chứng |
|---|---|---|
| ID.AM-1 (kiểm kê phần cứng, phần mềm) | Kiểm kê máy chạy lab, Docker, container, thư viện, phiên bản | `docs/identify/asset-inventory.md` |
| ID.AM-2 (kiểm kê dịch vụ, cổng) | Liệt kê cổng công khai/nội bộ, đối chiếu bằng Nmap | `asset-inventory.md` mục 3; `scans/*/nmap-*.txt` |
| ID.AM-5 (ưu tiên tài sản theo mức quan trọng) | Phân loại dữ liệu, chấm C-I-A, bảng xếp hạng ưu tiên | `docs/identify/data-classification.md` |
| ID.RA-1 (nhận diện lỗ hổng) | Nmap, ZAP, `npm audit`, kiểm tra D1–D10 ở hai chế độ | `docs/identify/scans/`, `manual-checks.md`, `owasp-categories.md` |
| ID.RA-5 (xác định và xếp hạng rủi ro) | Sổ đăng ký 17 rủi ro, ma trận nhiệt, so sánh hai chế độ, đề xuất GĐ3 | `risk-register.md`, `comparison.md` |

### Danh sách ảnh cần chụp cho chương này

| Hình | Nội dung | Nơi chụp |
|---|---|---|
| 4.1 | `docker compose ps` | Terminal, thư mục gốc dự án |
| 4.2 | Kết quả Nmap ngoài/trong | `scans/baseline/nmap-*.txt` (và hardened) |
| 4.3 | Báo cáo ZAP HTML | `scans/*/zap-baseline.html`, `zap-api.html` |
| 4.4 | `npm audit` | Terminal trong `backend/` và `frontend/` |
| 4.5 | Mã trả về D5a/D5b | `scans/*/checks.json` hoặc đầu ra script |
| 4.6 | Ma trận nhiệt | `risk-register.md` mục 2 |
| 4.7 | Swagger baseline so với hardened | Trình duyệt `/api/docs/` |
