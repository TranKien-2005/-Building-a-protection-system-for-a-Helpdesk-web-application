# 10 ảnh chụp màn hình nên chụp cho báo cáo

Chụp từ http://localhost:8080 trên dữ liệu seed (xem tài khoản ở [README](../README.md)). Chụp cả ảnh sáng/tối nếu cần minh họa giao diện; mỗi ảnh nên đặt chú thích dạng "Hình X.Y: ..." kèm mục NIST CSF 1.1 tương ứng.

| # | Trang / màn hình | Tài khoản và trạng thái cần chụp | Dùng cho chương / mục NIST |
|---|---|---|---|
| 1 | Terminal: `docker compose --env-file backend/.env.baseline ps` | Cả 3 container `healthy`, cột PORTS chỉ `web` có `0.0.0.0:8080->8080` | Kiến trúc; ID.AM-1 (kiểm kê dịch vụ, cổng) |
| 2 | Trang đăng nhập `/login` | Chưa đăng nhập, giao diện sáng, thấy bố cục hai cột | Giới thiệu hệ thống; PR.AC-1 |
| 3 | Tổng quan `/` | `admin@itdesk.local`: 4 thẻ số liệu, 3 biểu đồ, danh sách SLA sắp/quá hạn | Giới thiệu hệ thống; ID.AM-5 |
| 4 | Danh sách ticket `/tickets` | `agent1`: bảng có huy hiệu trạng thái/ưu tiên, bộ lọc và ô tìm kiếm; chụp thêm chế độ Kanban đủ 5 cột | Chức năng chính; PR.AC-4 (phạm vi theo vai trò) |
| 5 | Chi tiết ticket mật | `agent1` mở ticket mật được giao: nhãn "Mật", bình luận nội bộ có nhãn riêng, SLA, tệp đính kèm | PR.AC-4, PR.DS-1 (bảo vệ dữ liệu nhạy cảm) |
| 6 | Cùng ticket mật, đối chiếu quyền | `employee3` mở đường dẫn ticket mật của người khác: hiện 404; đặt cạnh ảnh 5 | PR.AC-4 (kiểm soát truy cập), minh chứng trước/sau |
| 7 | Quản lý người dùng `/admin/users` | `admin`: danh sách có vai trò, phòng ban, trạng thái; chụp thêm hộp thoại đổi vai trò hoặc mở khóa tài khoản | PR.AC-1, PR.AC-4 |
| 8 | Nhật ký kiểm toán `/admin/audit` | `admin`: lọc `login_failed` hoặc `confidential_ticket_viewed`, thấy IP, thời gian, người thực hiện | DE.AE-3, DE.CM-1 (Detect), RS.AN-1 |
| 9 | Hai ảnh đặt cạnh nhau: `http://localhost:8080/api/docs/` ở baseline (Swagger mở) và ở hardened (không còn) | Cùng URL, hai chế độ; chụp thêm tab Network thấy header `X-Powered-By: Express` (baseline) so với CSP/HSTS (hardened) | PR.IP-1 (cấu hình nền), ID.RA-1; bảng trước/sau |
| 10 | Terminal: kiểm tra rate limit và khóa tài khoản ở hardened | Chuỗi mã trả về `401 ... 401 429 429` khi đăng nhập sai liên tiếp, và đăng nhập đúng sau 5 lần sai trả `423 ACCOUNT_LOCKED`; ảnh ứng dụng báo "thử quá nhiều lần" | PR.AC-7, DE.CM-7, RS.MI-1 |

Gợi ý bổ sung nếu còn thời gian (không nằm trong 10 ảnh): kết quả `npm audit` (xem [quality-report.md](quality-report.md) mục 5), `docker compose logs api` với dòng JSON `login_failed`, sơ đồ Mermaid trong [architecture.md](architecture.md) hiển thị trên GitHub/VS Code.

Lưu ý khi chụp: dùng dữ liệu giả của lab, che các giá trị bí mật nếu có hiện ra (`JWT_SECRET`, token), và không chụp cửa sổ có thông tin cá nhân thật của nhóm.
