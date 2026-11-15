# So sánh BASELINE và HARDENED — ITDesk (ID.RA-1)

Hai chế độ dùng **cùng mã nguồn và cùng image**, chỉ khác tệp cấu hình môi trường (`backend/.env.baseline` so với `backend/.env.hardened`). Số liệu lấy từ `scans/` và `manual-checks.md`. Baseline chạy trên volume có sẵn; hardened chạy trên volume sạch, seed lại.

## 1. Bảng so sánh

| Hạng mục | Baseline | Hardened | Cải thiện |
|---|---|---|---|
| Header bảo mật API (5 header chính) | 0/5 | 5/5 | Có |
| Header bảo mật trang web (Nginx) | 3/5 (thiếu CSP, HSTS) | 3/5 (thiếu CSP, HSTS) | **Không** — công tắc chỉ tác động API |
| Lộ `X-Powered-By` | `Express` | Không có | Có |
| Header `Server` | `nginx` | `nginx` (không số phiên bản) | Không đổi |
| CORS với Origin lạ | Phản hồi `ACAO: http://evil.example` | Không có header ACAO | Có |
| Thông báo lỗi | Cấu trúc chuẩn, không stack (VERBOSE_ERRORS=true chưa gây lỗi 500 để quan sát) | Cấu trúc chuẩn | Không so sánh được đầy đủ |
| Swagger `/api/docs` | 200 (công khai) | 401 | Có |
| Giới hạn tần suất | Không (12/12 lần là 401) | 429 từ lần thứ 11 | Có |
| Khóa tài khoản | Ngưỡng 1000 → không khóa | Khóa (423) từ lần thứ 6 | Có |
| Admin mở khóa tài khoản | Không cần | 200 | Có |
| JWT: thuật toán / hạn | HS256 / 30 ngày (2.592.000 s) | HS256 / 30 phút (1.800 s) | Có (giảm 1.440 lần) |
| Chính sách mật khẩu | Chấp nhận 8–11 ký tự yếu | Từ chối cả 4 mẫu yếu | Có |
| Giới hạn upload | 20 MB | 5 MB | Có (cả hai đều từ chối loại tệp lạ, lưu tên UUID) |
| Ma trận phân quyền (106 yêu cầu) | 106/106 khớp | 106/106 khớp | Như nhau (đã đúng sẵn) |
| Ghi audit log sự kiện bảo mật | Có | Có, thêm `account_locked`, `rate_limited` | Có |
| ZAP baseline (web): số loại cảnh báo High / Medium / Low / Info | 0 / 1 / 4 / 3 | 0 / 1 / 4 / 3 | Không đổi (CSP vẫn thiếu) |
| ZAP baseline (web): số lượt cảnh báo (instances) Medium / Low / Info | 3 / 15 / 12 | 3 / 14 / 12 | Giảm 1 (CORP trên 1 URL) |
| ZAP API: số loại High / Medium / Low / Info | 0 / 0 / 4 / 3 | 0 / 0 / 2 / 3 | Có (hết `X-Powered-By` và `X-Content-Type-Options`) |
| ZAP API: số lượt Low / Info | 19 / 87 | 13 / 94 | Low giảm; Info tăng do có 19 phản hồi 429 (rate limit hoạt động) |
| `npm audit` back-end (tổng; prod) | 10 (1 critical, 3 high, 6 low); prod: 4 | Như nhau | **Không** — cùng lockfile |
| `npm audit` front-end (tổng; prod) | 12 (2 high, 10 moderate); prod: 3 | Như nhau | **Không** |
| Cổng mở từ máy host | 8080 (nginx); 4000 closed | 8080 (nginx); 4000 closed | Như nhau |
| Cổng trong mạng Docker | web 8080; api 4000 (nhận diện "Node.js Express framework"); db 5432 (PostgreSQL 9.6.0+) | web 8080; api 4000 (không còn nhận diện Express, dịch vụ "unrecognized"); db 5432 | Một phần: banner API bị giấu |
| Role DB là superuser | Có | Có | **Không** |
| Kết quả script D1–D10 | 8 Pass / 9 Fail / 1 Info | 14 Pass / 4 Fail (2 Fail do script, xem `manual-checks.md`) | Có |

## 2. Nhận xét

**Rủi ro hardened đã giảm.** Các rủi ro do cấu hình dễ dãi đều được xử lý: tấn công dò mật khẩu (R-01, từ 20 điểm xuống mức kiểm soát được nhờ 429/423), JWT sống 30 ngày (R-02), mật khẩu yếu (R-03), CORS (R-06), Swagger (R-10), lộ `X-Powered-By` (R-11, một phần), lỗi chi tiết (R-14). Điều này khớp với kết quả ZAP API: số loại cảnh báo Low giảm từ 4 xuống 2. Phân quyền theo vai trò và đối tượng (ticket mật, `/api/admin/*`) đã đúng ở cả hai chế độ, nên hardened không thay đổi ở khía cạnh này.

**Rủi ro còn lại.**
1. *Thư viện có lỗ hổng* (R-12, R-13, R-15, R-17): giống hệt ở hai chế độ vì cùng `package-lock.json`; chỉ nâng cấp thư viện hoặc giảm bề mặt tiếp xúc mới xử lý được. Phần nằm trong production đáng chú ý nhất là `zod` (high) và chuỗi `bcrypt → tar` (critical nhưng chỉ ảnh hưởng lúc cài đặt).
2. *Trang tĩnh do Nginx phục vụ* không có CSP/HSTS ở cả hai chế độ (R-04, R-07, R-16) — cấu hình hardened không bao phủ lớp này; cần sửa `security-headers.conf` hoặc xử lý ở WAF.
3. *Hạ tầng*: role DB superuser (R-05), cổng 8080 gắn mọi giao diện (R-08), không có TLS (R-04).
4. *Giám sát*: chưa có cảnh báo (R-09) — thuộc GĐ4.

**Phần WAF sẽ xử lý ở GĐ3.** WAF phù hợp với các rủi ro ở tầng HTTP: bổ sung CSP/HSTS/header, kết thúc TLS, ẩn banner `Server`, chặn đường dẫn tài liệu, giới hạn kích thước body, giảm brute force kết hợp Fail2ban. WAF **không** sửa được lỗi thư viện, role DB quá quyền hay logic phân quyền; các mục này phải vá ở code/cấu hình.

**Giới hạn của so sánh.** ZAP API scan chạy khi chưa đăng nhập, nên chưa thử injection/XSS sâu trên các endpoint cần token; baseline và hardened có dữ liệu nền khác nhau (volume không xóa so với volume sạch); số lượt cảnh báo Info của hardened tăng do rate limit trả 429, không phải do thêm điểm yếu.
