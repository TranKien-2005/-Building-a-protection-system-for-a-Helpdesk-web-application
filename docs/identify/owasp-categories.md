# Các nhóm điểm yếu cần đánh giá — OWASP Top 10 (2021)

Danh sách này là phạm vi đánh giá của Giai đoạn 2 (ID.RA-1). Cột "Cách đánh giá" tham chiếu các công cụ và kiểm tra đã thực hiện: Nmap, OWASP ZAP (baseline + API), `npm audit`, và bộ kiểm tra D1–D10 trong `docker/scripts/identify-checks.mjs` (kết quả ở `manual-checks.md`).

| # | Nhóm OWASP | Áp dụng cho ITDesk? | Khu vực liên quan | Cách đánh giá ở GĐ2 |
|---|---|---|---|---|
| A01 | Broken Access Control (kiểm soát truy cập bị phá vỡ) | **Có** — trọng yếu | `/api/tickets/:id` và `/comments` (ticket mật `is_confidential`), `/api/attachments/:id/download`, `/api/admin/*`, `PATCH /api/tickets/:id` (đổi priority/assignee), phân vai employee/agent/admin | Kiểm tra D6: ma trận phân quyền 3 vai trò × toàn bộ endpoint trong `docs/api-contract.md`, so với ma trận quyền (200/403/404); kiểm tra ticket mật và `/api/admin/*` |
| A02 | Cryptographic Failures (lỗi mã hóa) | **Có** | Lưu mật khẩu (`password_hash`), ký JWT (`JWT_SECRET`, thuật toán), truyền tải HTTP không TLS ở lab, header HSTS | D7 (giải mã JWT: thuật toán, hạn, trường); D1 (HSTS); kiểm tra tiền tố băm bcrypt trong DB; ZAP baseline |
| A03 | Injection | **Có** | Tìm kiếm ticket (`GET /api/tickets?q=`), bộ lọc/sắp xếp, trường văn bản ticket/bình luận (XSS qua nội dung hiển thị bằng Markdown) | ZAP API scan (active) với tập endpoint OpenAPI; ZAP baseline (thụ động); rà soát cách truy vấn DB trong `backend/src/services` ở mức đọc |
| A04 | Insecure Design (thiết kế thiếu an toàn) | **Có** | Luồng quên/đặt lại mật khẩu, khóa tài khoản, giới hạn tần suất, quy tắc ticket mật | D5 (rate limit, khóa tài khoản), D9 (chính sách mật khẩu); đối chiếu thiết kế với `docs/api-contract.md` mục 1.3 |
| A05 | Security Misconfiguration (cấu hình sai) | **Có** — trọng yếu | Header bảo mật Nginx/Express, CORS, `X-Powered-By`, Swagger `/api/docs`, thông báo lỗi chi tiết, `NODE_ENV`, role DB superuser, cổng mở | D1 (header), D2 (CORS), D3 (lỗi), D4 (Swagger/health), Nmap (cổng, banner), ZAP baseline |
| A06 | Vulnerable and Outdated Components (thành phần lỗi thời) | **Có** | Thư viện back-end (express, multer, jsonwebtoken...), front-end (vite, react-router...), image nền Node 20/Debian, PostgreSQL 16, nginx 1.27 | `npm audit` cho `backend/` và `frontend/` (tách prod/dev); Nmap `-sV` phát hiện phiên bản dịch vụ; ghi phiên bản image ở `asset-inventory.md` |
| A07 | Identification and Authentication Failures (lỗi xác thực) | **Có** | `POST /api/auth/login`, `change-password`, `forgot/reset-password`, vòng đời JWT | D5 (429/423), D7 (JWT), D9 (mật khẩu yếu), kiểm tra thông báo đăng nhập sai không phân biệt email/mật khẩu |
| A08 | Software and Data Integrity Failures (toàn vẹn phần mềm và dữ liệu) | **Có, mức hạn chế** | Chuỗi cung ứng npm (lockfile), CI chưa có; dữ liệu tải lên; audit_logs có thể bị sửa nếu có quyền DB | `npm audit` (chuỗi cung ứng); D8 (tệp tải lên); ghi nhận role DB superuser ở `asset-inventory.md`; chỉ mô tả, không thử nghiệm sửa log |
| A09 | Security Logging and Monitoring Failures (thiếu ghi log và giám sát) | **Có** | `audit_logs`, log JSON `app.log`, log Nginx; chưa có cảnh báo (sẽ làm ở GĐ4) | D10: xác nhận các sự kiện `login_failed`, `account_locked`, `forbidden_access`... xuất hiện trong `audit_logs` và log JSON |
| A10 | Server-Side Request Forgery (SSRF) | **Không áp dụng ở bản hiện tại** | Ứng dụng không có chức năng gọi URL do người dùng cung cấp (webhook, công cụ chẩn đoán thiết bị nằm trong mục "nếu còn thời gian", chưa làm) | Rà soát danh mục endpoint (`docs/api-contract.md` mục 10): không có endpoint nhận URL; ghi nhận để kiểm tra lại nếu thêm webhook |

## Ghi chú về phạm vi

- Báo cáo mô tả điểm yếu ở mức **loại lỗ hổng, ảnh hưởng, cách phát hiện, cách vá**; không kèm bộ công cụ tấn công.
- ZAP API scan chạy **không đăng nhập**, nên phần lớn endpoint có xác thực trả `401` và không bị thử sâu; phần kiểm tra theo vai trò được bù bằng D6 (có đăng nhập 3 vai trò).
- Nhóm A03 chỉ được kết luận ở mức "chưa phát hiện bằng công cụ tự động" nếu ZAP không báo; đây không phải bằng chứng tuyệt đối về việc không có injection.
