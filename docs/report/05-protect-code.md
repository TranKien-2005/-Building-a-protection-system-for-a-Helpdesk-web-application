# Chương 5 (phần 5.2) — Protect: vá mã nguồn và hardening

**NIST CSF 1.1:** PR.AC-1 (quản lý danh tính và xác thực), PR.AC-4 (quản lý quyền truy cập theo nguyên tắc tối thiểu), PR.DS-1 (bảo vệ dữ liệu lưu trữ), PR.DS-2 (bảo vệ dữ liệu khi truyền), PR.IP-1 (cấu hình nền tảng bảo mật), PR.IP-12 (kế hoạch quản lý lỗ hổng). Đầu vào: sổ rủi ro GĐ2 (`docs/identify/risk-register.md`) và danh mục việc cần vá `docs/protect/hardening-backlog.md`.

> **Trạng thái bản nháp (17/11/2026):** các mục 5.2.1–5.2.4 và 5.2.7 dùng số liệu đã đo trong lab (`docs/protect/hardening-backlog.md` mục 7; kết quả thô ở `docs/protect/raw/after-3b-*`). Mục 5.2.5, 5.2.6 và 5.2.8 dùng kết quả quét lại ngày 17/11/2026 (`docs/protect/before-after.md`). Ảnh chụp thật còn thiếu ghi. Các hình 5.15–5.26 là ảnh chụp thật cần chụp theo `docs/protect/screenshots-3b-can-chup.md`; chưa chụp thì giữ chú thích.

## 5.2.1 Mục tiêu, phạm vi và phương pháp

WAF (mục 5.1) là lớp bảo vệ bổ trợ: nó không thấy được lỗi logic, cấu hình hay nội dung tệp tải lên. Mục này trình bày lớp bảo vệ **trong mã và cấu hình** của ứng dụng, theo nguyên tắc phòng thủ nhiều lớp (*defense in depth*): mỗi rủi ro chính trong sổ rủi ro có ít nhất một biện pháp không phụ thuộc WAF.

**Hai phiên bản so sánh.** Hệ thống dùng **cùng một mã nguồn** cho hai chế độ; khác biệt nằm ở tệp cấu hình môi trường. `baseline` là cấu hình dễ dãi (mốc trước khi bảo vệ), `hardened` là cấu hình đã bảo vệ. Cách này giúp so sánh trước/sau công bằng vì chỉ đổi biện pháp, không đổi chức năng. Các biện pháp mới ở 3b đã được thêm vào mã nguồn và áp dụng cho cả hai chế độ khi không thể tắt bằng cấu hình (ví dụ kiểm tra nội dung tệp, vai trò DB quyền tối thiểu); phần còn lại do cấu hình `hardened` bật (hạn token, giới hạn tần suất, độ phức tạp mật khẩu, header đầy đủ).

**Phương pháp.**
1. Rà soát mã theo nhóm (truy vấn SQL, phân quyền, JWT, tải tệp) và đối chiếu với sổ rủi ro; kết quả là danh mục việc có mã, mức ưu tiên, khả năng WAF xử lý và cách kiểm chứng.
2. Mỗi biện pháp được vá kèm **kiểm thử tự động** hoặc **phép thử trực tiếp** trong lab; hồi quy bằng bộ kiểm thử có sẵn.
3. Quyết định chấp nhận rủi ro được ghi kèm lý do (5.2.7).

Kết quả rà soát đáng chú ý: **không phát hiện lỗi SQL injection** trong mã (mọi giá trị người dùng đi qua tham số `$n`; các phần nội suy chuỗi đều là hằng số hoặc danh sách trắng), và **phân quyền đạt** (kiểm tra tập trung ở tầng service, khớp ma trận quyền; 106/106 yêu cầu khớp ở GĐ2 và vẫn khớp sau vá). Các lỗi cần vá tập trung ở xác thực phiên, tải tệp, đặc quyền cơ sở dữ liệu, header và thư viện.

## 5.2.2 Xác thực, phiên và kiểm soát truy cập (PR.AC-1, PR.AC-4)

| Mã | Rủi ro | Biện pháp | Kiểm chứng |
|---|---|---|---|
| RL-01 | R-01 dò mật khẩu (điểm 20) | Khóa tài khoản sau 5 lần sai (đã có ở `hardened`); **bổ sung:** đổi mật khẩu với mật khẩu hiện tại sai cũng tính vào bộ đếm khóa; quên mật khẩu giới hạn 3 lần/15 phút cho mỗi email, chỉ token mới nhất còn hiệu lực; phản hồi luôn chung chung để không lộ email có tồn tại | Đăng nhập sai: lần 1–5 trả 401, lần 6–10 trả 423, lần 11 trở đi trả 429 (giới hạn 10 lần/phút/IP) — Hình 5.17; test tự động đổi mật khẩu sai → khóa, quên mật khẩu vượt ngưỡng |
| JWT-01 | R-02 token (điểm 16) | Token chỉ chấp nhận thuật toán `HS256` và kiểm tra `iss`, `aud`; hạn 30 phút ở `hardened`; thêm `token_version` (claim `tv`): đổi hoặc đặt lại mật khẩu tăng phiên bản nên **mọi token cũ bị từ chối ngay**; vai trò, khóa và vô hiệu hóa tài khoản vốn đã có hiệu lực ngay vì ứng dụng nạp lại người dùng từ DB ở mỗi yêu cầu | Test: token thiếu `iss`/`aud`, sai `tv`, `alg=none` đều 401; đổi mật khẩu → token cũ 401, đăng nhập lại bằng mật khẩu mới dùng được; sự kiện `token_revoked` |
| CFG-01 | R-02, R-14 | Từ chối khởi động ở `NODE_ENV=production` nếu `JWT_SECRET` yếu (chứa từ mẫu hoặc ít ký tự khác nhau), `VERBOSE_ERRORS=true`, `CORS_ORIGINS=*` hoặc kết nối DB bằng superuser; lỗi 4xx của bộ phân tích body trả đúng 4xx thay vì 500; thân lỗi có `requestId` để đối chiếu log | Test cấu hình production; test charset không hỗ trợ trả 415 |
| DB-01 | R-05 ứng dụng chạy bằng superuser (điểm 10) | Ứng dụng kết nối bằng vai trò **`itdesk_app`** (không superuser, không tạo DB/role); chỉ `SELECT/INSERT/UPDATE`, **không bao giờ `DELETE`**; `audit_logs` chỉ `SELECT, INSERT` nên ứng dụng bị chiếm cũng không sửa hoặc xóa được nhật ký; thu hồi quyền tạo đối tượng ở schema `public`; `itdesk_backup` chỉ đọc cho `pg_dump`. Vai trò bootstrap chỉ dùng lúc khởi tạo và bị gỡ khỏi tiến trình máy chủ | Truy vấn thật bằng `itdesk_app`: `DELETE`/`UPDATE audit_logs`, `CREATE TABLE`, `DROP TABLE`, đọc `schema_migrations` đều bị từ chối (Hình 5.15, 5.16); test tự động trong `tests/hardening.test.js` |

![Hình 5.15](images/hinh-5-15-db-vai-tro.png)

*Hình 5.15: Vai trò PostgreSQL: `itdesk` (bootstrap, chỉ dùng lúc khởi tạo) có đặc quyền; `itdesk_app` và `itdesk_backup` không có đặc quyền nào (cả bốn cột `f`).*

![Hình 5.16](images/hinh-5-16-db-bi-tu-choi.png)

*Hình 5.16: Kết nối bằng `itdesk_app`: `DELETE`/`UPDATE audit_logs`, `CREATE TABLE`, `DROP TABLE` và đọc `schema_migrations` đều bị từ chối. Mật khẩu lấy từ tệp env bằng lệnh, không hiển thị.*

![Hình 5.17](images/hinh-5-17-khoa-423-429.png)

*Hình 5.17: Đăng nhập sai 12 lần liên tiếp với tài khoản thử nghiệm: lần 1–5 trả 401, lần 6–10 trả 423 (khóa tài khoản), lần 11–12 trả 429 (giới hạn tần suất theo IP).*

![Hình 5.18](images/hinh-5-18-khoa-423-429-web.png)

*Hình 5.18: Giao diện hiển thị thông báo khóa tạm thời khi tài khoản bị khóa.*

**Phân quyền theo vai trò (PR.AC-4)** đã đạt từ GĐ2 và được giữ nguyên: ma trận 106 yêu cầu (nhân viên, kỹ thuật viên, quản trị) khớp 106/106 sau vá, kể cả khi ứng dụng chạy bằng `itdesk_app` (`docs/protect/raw/after-3b/hardened/permission-matrix.json`). Nguyên tắc tối thiểu được áp dụng thêm ở tầng dữ liệu nhờ DB-01.

## 5.2.3 Bảo vệ dữ liệu và tệp tải lên (PR.DS-1, PR.DS-2)

**Tệp tải lên (UP-01).** Ca kiểm thử `A-UPL2` (mã PHP trong nội dung tệp `.txt`) **lọt qua WAF** vì luật CRS ở paranoia 1 không kiểm tra nội dung tệp. Ở mã, tệp văn bản nay bị từ chối nếu 8 KB đầu chứa thẻ mã thực thi (`<?php`, `<?=`, `<script`, `<%`, dòng khởi đầu `#!`). Các kiểm tra đã có được giữ nguyên: loại và đuôi khớp danh sách trắng, byte đặc trưng (*magic bytes*) cho PNG/JPEG/PDF, tên lưu là UUID, giới hạn dung lượng và số tệp, tải về với `Content-Disposition: attachment` và `X-Content-Type-Options: nosniff`.

Kết quả: ca `A-UPL2` trả **415 do ứng dụng từ chối** (trước vá: 201). Mẫu thử dùng nội dung vô hại `<?php /* ITDESK TEST PAYLOAD */ ?>`; lý do từ chối được xác nhận là *nội dung* nhờ bản ghi `upload_rejected` với `reason: executable_content` (đuôi và MIME hợp lệ, kích thước 34 byte) — Hình 5.19, 5.17b. Sự kiện `upload_rejected` (kèm `reason`: `type_or_extension`, `content_mismatch`, `executable_content`, `too_large`) là sự kiện **mới**, phục vụ giám sát ở chương Detect. Hạn chế: ảnh và PDF chỉ được kiểm tra vài byte đầu nên tệp đa hình (*polyglot*) vẫn có thể lọt; rủi ro thực tế thấp vì tệp luôn được tải về dạng đính kèm, không thực thi trên máy chủ.

![Hình 5.19](images/hinh-5-19-upl2-415.png)

*Hình 5.19: Ca `A-UPL2` sau vá: HTTP 415, qua WAF (score=0, không có Rule ID) và do ứng dụng từ chối.*

![Hình 5.20](images/hinh-5-20-upload-rejected.png)

*Hình 5.20: Audit log ghi `upload_rejected` với `reason: executable_content`, `mime: text/plain`, `size: 34`: lý do từ chối là nội dung, không phải đuôi tệp hay dung lượng.*

**Bí mật trong nhật ký (LOG-01).** Luồng "quên mật khẩu" trước đây ghi liên kết chứa token vào log JSON, nên bất kỳ ai (hoặc hệ thống giám sát) đọc được log có thể dùng token trong 30 phút. Nay liên kết chỉ được ghi khi `MAIL_MOCK_LOG_LINK=true` (bật ở `baseline` để minh họa luồng, tắt ở `hardened`).

**Toàn vẹn nhật ký (PR.DS-1).** Nhờ DB-01, bảng `audit_logs` chỉ thêm, không sửa, không xóa bằng tài khoản ứng dụng.

**Dữ liệu khi truyền (PR.DS-2).** Hệ thống vẫn dùng HTTP ở cổng 8080: **chưa có TLS và HSTS** (R-04, điểm 12). Đây là hạn chế còn lại (5.2.7), việc kết thúc TLS đặt ở lớp WAF do Bạn B đảm nhiệm. Các header chống đánh cắp/nhúng dữ liệu được trình bày ở 5.2.4.

## 5.2.4 Hardening cấu hình, header, mạng và thư viện (PR.IP-1, PR.IP-12)

| Mã | Biện pháp | Chi tiết và kiểm chứng |
|---|---|---|
| HDR-01 | Header cho API | `Cache-Control: no-store` và `Permissions-Policy` khi `SECURITY_HEADERS=full`; test tự động kiểm header |
| HDR-02 | Header cho trang tĩnh | `Content-Security-Policy` chặt (`default-src 'self'`; script chỉ cùng nguồn và một script nội tuyến xác định bằng băm `sha256`; `object-src 'none'`; `frame-ancestors 'none'`), `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` (Hình 5.21). Giao diện thật (đăng nhập, dashboard, danh sách ticket, chế độ tối) đã được mở trong trình duyệt và Console không có lỗi CSP (Hình 5.22). Chấp nhận `style-src 'unsafe-inline'` vì thư viện biểu đồ/UI chèn thuộc tính `style`. **HSTS chưa bật** vì chưa có TLS |
| NET-01 | Thu hẹp bề mặt mạng | Biến `WEB_BIND`: `127.0.0.1` ở `hardened` (chỉ máy host truy cập được cổng 8080), `0.0.0.0` ở `baseline` làm đối chứng. Đã kiểm tra container vẫn truy cập được qua `waf:8080` và `host.docker.internal:8080` để phục vụ quét |
| LIB-01 | Quản lý lỗ hổng thư viện | Nâng `bcrypt` 5.1.1 → 6.0.0, loại bỏ chuỗi phụ thuộc `node-pre-gyp`/`tar` (1 mức critical và 2 mức high ở production). `npm audit --omit=dev` backend giảm từ **4 xuống 1** (chỉ còn `zod`, đã chấp nhận). Băm mật khẩu `$2b$` cũ vẫn xác minh được (đã thử đăng nhập 3 vai trò bằng băm có sẵn sau khi dựng lại image) — Hình 5.23 |

![Hình 5.21](images/hinh-5-21-header-csp.png)

*Hình 5.21: Header của trang tĩnh (hardened): `Content-Security-Policy` chặt (script chỉ cùng nguồn và một script xác định bằng băm), `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Frame-Options`, `nosniff`; chưa có HSTS vì chưa có TLS.*

![Hình 5.22](images/hinh-5-22-giao-dien-sau-csp.png)

*Hình 5.22: Giao diện (đăng nhập `agent1`, trang Tổng quan có biểu đồ) vẫn hoạt động đầy đủ sau khi bật CSP.*

![Hình 5.23](images/hinh-5-23-npm-audit.png)

*Hình 5.23: `npm audit` backend. Phần trên: kết quả trước vá (toàn bộ gồm cả thư viện phát triển: 10 lỗ hổng, 1 critical, 3 high, 6 low; riêng phần chạy thật là 4). Phần dưới: sau khi nâng `bcrypt` 6.0.0, `npm audit --omit=dev` còn 1 lỗ hổng (`zod`, mức high, đã chấp nhận rủi ro).*

Nguyên tắc chung (PR.IP-1): cấu hình bảo mật nằm ở tệp môi trường tách khỏi mã, có chốt chặn khởi động ở môi trường production để cấu hình yếu không chạy âm thầm; mọi biến mới có mẫu trong `.env.example` và không chứa bí mật thật.

## 5.2.5 Kết quả so sánh trước/sau

Hai chế độ dùng cùng mã nguồn, nên **TRƯỚC** là kết quả quét GĐ2 (`docs/identify/scans/`, giữ nguyên) và **SAU** là kết quả quét lại ngày 17/11/2026 ở ba cấu hình: hardened + WAF (paranoia 1), hardened không WAF và baseline (kiểm nhanh). Dữ liệu thô ở `docs/protect/raw/after-3b/`; bảng đầy đủ và cách tính điểm ở `docs/protect/before-after.md`. Bảng tổng hợp so sánh (Hình 5.25):

| Hạng mục | TRƯỚC (GĐ2) | SAU (17/11, hardened) |
|---|---|---|
| ZAP trang web | 1 Medium, 4 Low, 3 Info | 1 Medium, 0 Low, 1 Info (cảnh báo còn lại: CSP `style-src 'unsafe-inline'`) — Hình 5.24 |
| ZAP API | 2 Low, 3 Info (hardened) | 1 Low, 1 Info |
| ZAP mức High | 0 | 0 |
| `npm audit` backend (production) | 4 (1 critical, 3 high) | 1 (`zod`, chấp nhận) — Hình 5.23 |
| `npm audit` frontend (production) | 3 | 3 (không đổi) |
| Kiểm tra cấu hình D1–D10 | Baseline 8 Pass/9 Fail/1 Info; hardened 14 Pass/4 Fail | Baseline 8/9/1 (không đổi); hardened 14 Pass/4 Fail |
| Header trang web (5 loại) | 3/5 | 4/5 (thêm CSP; còn thiếu HSTS) |
| Ma trận phân quyền | 106/106 | 106/106 ở cả ba cấu hình |
| Ca hợp lệ (26) | 26/26, 0 chặn nhầm | 26/26 ở cả ba cấu hình, 0 chặn nhầm |
| Ca tấn công (21), hardened + WAF | 19 ModSecurity + 1 Nginx + 1 lọt (`A-UPL2` → 201) | 19 ModSecurity + 1 Nginx + 1 ứng dụng từ chối (`A-UPL2` → 415) + 0 lọt — Hình 5.19, 5.20 |
| Vai trò DB của ứng dụng | Superuser | `itdesk_app`, không đặc quyền — Hình 5.15, 5.16 |
| Cổng công khai | `0.0.0.0:8080` | `127.0.0.1:8080` (5 địa chỉ IPv4 của máy khác loopback đều từ chối) |
| Kiểm thử backend | 46/46 | 68/68 |

![Hình 5.24](images/hinh-5-24-zap-sau.png)

*Hình 5.24: Báo cáo OWASP ZAP sau vá (hardened + WAF, trang web): 0 High, 1 Medium (CSP `style-src unsafe-inline`), 0 Low, 1 Informational; trước vá là 1 Medium, 4 Low, 3 Informational.*

![Hình 5.25](images/hinh-5-25-bang-truoc-sau.png)

*Hình 5.25: Bảng so sánh trước/sau trong `docs/protect/before-after.md` (mục 1.1).*

Điểm rủi ro (thang L × I của sổ rủi ro GĐ2; điểm SAU là ước lượng của nhóm theo quy tắc ở `before-after.md` mục 3): tổng 17 rủi ro **152 → 72**. Phân bố mức: trước 1 Nghiêm trọng, 2 Cao, 11 Trung bình, 3 Thấp; sau 0 Nghiêm trọng, 0 Cao, 5 Trung bình (R-01, R-04, R-05, R-07, R-09), 12 Thấp.

| Mã | Điểm trước → sau | Trạng thái |
|---|---|---|
| R-01 dò mật khẩu | 20 → 8 | Giảm |
| R-02 JWT | 16 → 4 | Đã xử lý |
| R-03 mật khẩu yếu | 16 → 4 | Đã xử lý |
| R-04 TLS/HSTS | 12 → 12 | Còn lại |
| R-05 quyền DB | 10 → 6 | Giảm |
| R-06 CORS | 9 → 3 | Đã xử lý |
| R-07 CSP | 9 → 6 | Giảm |
| R-08 cổng công khai | 9 → 3 | Đã xử lý (hardened) |
| R-09 giám sát | 9 → 6 | Giảm một phần (cảnh báo thuộc GĐ4) |
| R-10 Swagger | 8 → 2 | Đã xử lý (hardened) |
| R-11 banner | 8 → 4 | Giảm |
| R-12 `zod` | 6 → 3 | Chấp nhận |
| R-13 `bcrypt`/`tar` | 6 → 3 | Đã xử lý |
| R-14 lỗi chi tiết | 6 → 3 | Đã xử lý |
| R-15 `react-router-dom` | 4 → 2 | Chấp nhận |
| R-16 header phụ | 2 → 1 | Đã xử lý |
| R-17 công cụ dev | 2 → 2 | Còn lại |

Nhận xét. (1) Các rủi ro Nghiêm trọng và Cao đều xuống mức Trung bình hoặc Thấp. (2) Ở chế độ baseline, bản vá mã không đổi kết quả cấu hình (vẫn 8 Pass/9 Fail): baseline cố ý dễ dãi, nên mức cải thiện đến từ cấu hình hardened cộng bản vá mã. (3) Phía frontend, `npm audit` không đổi. (4) Mẫu `A-UPL2` đã đổi sang nội dung vô hại để tránh phần mềm diệt virus cách ly tệp; kết luận 415 được xác nhận bằng bản ghi `upload_rejected` (`reason: executable_content`). (5) Kiểm nhanh baseline sau vá: khởi động, đăng nhập, 26/26 ca hợp lệ, ma trận 106/106 — Hình 5.23.

![Hình 5.26](images/hinh-5-26-baseline-kiem-nhanh.png)

*Hình 5.26: Kiểm nhanh chế độ baseline sau vá: 8 Pass, 9 Fail, 1 Info (như GĐ2, baseline cố ý dễ dãi), ma trận phân quyền `D6` Pass, upload `D8a/b/c` Pass, 26/26 ca hợp lệ.*

## 5.2.6 Phân tầng phòng thủ: WAF và ứng dụng bổ sung cho nhau

| Nhóm rủi ro | WAF chặn? | Biện pháp ở ứng dụng/cấu hình | Bằng chứng |
|---|:-:|---|---|
| Injection (SQLi, XSS, command injection, path traversal, CRLF) | **Có** (ModSecurity, 17 ca; Nginx từ chối 1 ca) | Truy vấn tham số hóa, danh sách trắng, kiểm tra đầu vào theo schema | 19 + 1 ca bị chặn; rà soát mã (không thấy lỗi injection) |
| Công cụ quét, tệp nhạy cảm, mẫu khai thác đã biết | **Có** | — | Luật 913100, 930130, 944150 |
| Upload tệp `.php` | **Có** (933110) | Danh sách loại/đuôi, byte đặc trưng, tên UUID | `A-UPL1` |
| **Mã thực thi trong nội dung tệp `.txt`** | **Không** | **Quét 8 KB đầu, từ chối (415), ghi `upload_rejected`** | `A-UPL2`: 201 → 415 |
| Phân quyền theo vai trò/đối tượng | **Không** | Kiểm tra ở tầng service, mặc định từ chối | Ma trận 106/106 |
| Dò mật khẩu theo tài khoản | **Không** | Khóa 5 lần (423), 10 lần/phút/IP (429), giới hạn quên mật khẩu theo email | D5a, D5b |
| Vòng đời token | **Không** | Hạn 30 phút, HS256, `iss`/`aud`, thu hồi theo `tv` | D7 và test JWT-01 |
| Mật khẩu yếu, CORS, Swagger, lộ lỗi | **Không** | Cấu hình hardened và chốt chặn production | D9, D2, D4a, D3 |
| Đặc quyền cơ sở dữ liệu | **Không** | `itdesk_app`/`itdesk_backup`, `audit_logs` chỉ thêm | Truy vấn quyền thật |
| Header bảo mật (CSP…) | **Không** | Nginx `web` và middleware API | ZAP web: 4 Low → 0 |
| Thư viện lỗi thời | **Không** | Nâng `bcrypt` 6.0.0; chấp nhận `zod`, `react-router-dom` | `npm audit` |
| TLS/HSTS | **Chưa** | Chưa làm (NET-02, Bạn B) | D1a |
| Cổng công khai | **Một phần** | `WEB_BIND=127.0.0.1` | Kiểm tra 5 địa chỉ IPv4 |

Thử nghiệm đối chứng khẳng định sự phân tầng: khi **tắt WAF** (hardened), 17/21 ca tấn công dạng chuỗi tới được ứng dụng (1 ca bị Nginx từ chối và 3 ca do chính ứng dụng từ chối: `A-SQLI4` bị kiểm tra đầu vào, `A-UPL1` và `A-UPL2` bị kiểm tra tệp); khi **bật WAF**, 19 ca bị ModSecurity chặn trước khi tới ứng dụng. Ngược lại, các rủi ro về phân quyền, phiên, mật khẩu và đặc quyền DB không đổi dù có hay không WAF. Kết luận: WAF giảm bề mặt tấn công dạng chuỗi đã biết; phần còn lại bắt buộc vá ở mã và cấu hình.

## 5.2.7 Rủi ro còn lại và hạn chế

Điểm "còn lại" là **ước lượng tạm** theo thang khả năng × tác động của sổ rủi ro; sẽ tính lại ở 3b-3.

| Rủi ro | Điểm trước | Điểm còn lại (tạm tính) | Lý do chấp nhận / việc còn lại |
|---|:-:|:-:|---|
| R-12 `zod` 3.25.76 (mức high) | 6 | 3 | Schema ITDesk không có mảng hay tập hợp ràng buộc (điều kiện khai thác); body JSON ≤ 100 KB, WAF giới hạn phần không phải tệp ≤ 1 MB. Nâng `zod` 4 là thay đổi lớn (viết lại tầng kiểm tra đầu vào, nâng thêm thư viện ở frontend) nên rủi ro hồi quy lớn hơn lợi ích |
| R-15 `react-router-dom` 6.26 (mức moderate) | 4 | 2 | Đã rà frontend: mọi điều hướng dùng đường dẫn nội bộ do ứng dụng tạo, không nhận URL từ người dùng |
| R-17 công cụ phát triển | 2 | 2 | Không nằm trong image chạy; chưa xử lý (LIB-04), `npm audit fix` không giải quyết phần lớn mà không hạ phiên bản `jest` |
| R-04 TLS/HSTS | 12 | 12 | **Chưa làm.** Cần kết thúc TLS ở WAF (NET-02, thuộc Bạn B); HSTS chỉ bật sau khi có TLS |

**Hạn chế khác.**
- Header `Access-Control-Allow-Headers: *` luôn được gửi do image WAF thêm vào; không kèm `Access-Control-Allow-Origin` với origin lạ nên chính sách CORS của `hardened` vẫn có hiệu lực. Chưa xử lý.
- CSP còn `style-src 'unsafe-inline'`: chỉ ảnh hưởng thuộc tính kiểu, script nội tuyến vẫn bị chặn trừ một script đã băm.
- Một số kiểm tra mới (thời hạn token, thông báo đăng nhập chung chung, giới hạn theo IP, CORS) mới được xác nhận bằng phép thử trực tiếp trong lab, chưa có kiểm thử tự động (xem `hardening-backlog.md` mục 7.5).
- Kiểm tra nội dung tệp chỉ bao phủ tệp văn bản; ảnh và PDF chỉ kiểm tra byte đầu.
- Bộ kiểm thử mang tính tiêu biểu, không thay thế đánh giá toàn diện; mọi thử nghiệm chỉ trong lab của nhóm với dữ liệu giả.

## 5.2.8 Hai điểm lệch so với kế hoạch và bảng ánh xạ NIST CSF 1.1

**Điểm lệch so với kế hoạch (đã được nhóm duyệt hoặc ghi nhận):**
1. **Không tạo vai trò `itdesk_migrate`** (kế hoạch ban đầu có ba vai trò). Quyết định DB-01: vai trò bootstrap `itdesk` chỉ dùng cho migrate, seed và tạo vai trò lúc khởi tạo; ứng dụng chạy bằng `itdesk_app`; thêm `itdesk_backup` chỉ đọc cho GĐ6. Lý do: đổi chủ sở hữu bảng trên volume có sẵn rủi ro cao mà lợi ích bảo mật gần như không đổi, vì thông tin bootstrap bị gỡ khỏi tiến trình máy chủ (`docker-entrypoint.sh`), nên máy chủ không bao giờ cầm quyền này.
2. **LIB-04 (công cụ phát triển) chưa làm.** Cảnh báo `npm audit` ở backend nay không còn (10 → 1, ngoài ý muốn nhờ cập nhật khóa phụ thuộc), nhưng ở frontend (vite, esbuild, typescript-eslint, minimatch) vẫn giữ nguyên; không nằm trong image chạy nên ưu tiên thấp.

**Bảng ánh xạ NIST CSF 1.1 (Protect, phần vá mã và hardening):**

| Mục NIST | Việc đã làm | Bằng chứng |
|---|---|---|
| **PR.AC-1** Quản lý danh tính và xác thực | Khóa tài khoản 5 lần (423), giới hạn 10 lần/phút/IP (429), đổi mật khẩu sai tính vào khóa, giới hạn quên mật khẩu theo email; mật khẩu tối thiểu 10 ký tự phức tạp; JWT 30 phút, ghim HS256, `iss`/`aud`, thu hồi theo `tv`; production từ chối cấu hình yếu | D5a, D5b, D7, D9 (`after-3b/hardened-waf/checks.json`); Hình 5.17; `tests/hardening.test.js` |
| **PR.AC-4** Quyền truy cập theo nguyên tắc tối thiểu | Phân quyền theo vai trò và đối tượng ở tầng service; vai trò DB `itdesk_app` (không `DELETE`, `audit_logs` chỉ thêm), `itdesk_backup` chỉ đọc | Ma trận 106/106 (`permission-matrix.json`); `db-roles.txt`, `db-app-denied.txt`; Hình 5.15, 5.16 |
| **PR.DS-1** Bảo vệ dữ liệu lưu trữ | `audit_logs` không sửa/xóa được bằng tài khoản ứng dụng; token đặt lại mật khẩu không ghi vào log ở hardened | `db-app-denied.txt`; test LOG-01 |
| **PR.DS-2** Bảo vệ dữ liệu khi truyền | CSP, `Cache-Control: no-store` cho API, kiểm tra nội dung tệp tải lên (415); **chưa có TLS/HSTS** | `static-headers.txt`, `api-headers.txt`; Hình 5.21, 5.19, 5.20; D1a |
| **PR.IP-1** Cấu hình nền tảng bảo mật | Cấu hình hardened tách khỏi mã; chốt chặn khởi động ở production; `WEB_BIND=127.0.0.1`; header COOP/CORP/Permissions-Policy; lỗi 4xx đúng mã, có `requestId` | `compose-ps.txt`, `lan-bind-check.txt`; ZAP web (4 Low → 0); Hình 5.22 |
| **PR.IP-12** Kế hoạch quản lý lỗ hổng | Nâng `bcrypt` 6.0.0 (`npm audit` backend production 4 → 1); phân tích và chấp nhận `zod`, `react-router-dom`; quét lại ZAP, Nmap, `npm audit` sau vá và lập bảng trước/sau | `npm-audit/`; `before-after.md`; Hình 5.23, 5.24, 5.25 |
