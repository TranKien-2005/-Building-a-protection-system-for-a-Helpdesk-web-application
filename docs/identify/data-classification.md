# Phân loại dữ liệu và mức quan trọng của tài sản — ITDesk (ID.AM-5)

## 1. Thang phân loại

**Mức nhạy cảm của dữ liệu**

| Mức | Ý nghĩa | Hệ quả nếu lộ |
|---|---|---|
| Công khai | Ai cũng xem được, không gây hại | Không đáng kể |
| Nội bộ | Chỉ dùng trong tổ chức | Ảnh hưởng vận hành, uy tín ở mức vừa |
| Nhạy cảm | Giới hạn theo người/vai trò | Gây hại cho cá nhân hoặc tổ chức, vi phạm quyền riêng tư |

**Mức quan trọng theo C-I-A** (Thấp = 1, Trung bình = 2, Cao = 3): **C**onfidentiality – bảo mật; **I**ntegrity – toàn vẹn; **A**vailability – sẵn sàng.

> Toàn bộ dữ liệu trong lab là dữ liệu giả. Mức phân loại dưới đây đánh giá **như thể** hệ thống chạy thật trong doanh nghiệp.

## 2. Phân loại dữ liệu chính

| Mã | Tài sản dữ liệu | Vị trí | Phân loại | C | I | A | Lý do |
|---|---|---|---|---|---|---|---|
| D-01 | Ticket thường (tiêu đề, mô tả, trạng thái) | `tickets` (A-31) | Nội bộ | 2 | 2 | 3 | Mô tả sự cố nội bộ; mất/sai làm gián đoạn hỗ trợ; hệ thống chính phục vụ công việc hằng ngày |
| D-02 | Ticket mật (`is_confidential = true`; 6 ticket) | `tickets` | **Nhạy cảm** | 3 | 3 | 2 | Có thể chứa sự cố nhân sự/an ninh/tài chính; chỉ người tạo, kỹ thuật viên được giao và admin được xem; lộ gây hại trực tiếp |
| D-03 | Bình luận công khai | `comments` | Nội bộ | 2 | 2 | 2 | Trao đổi xử lý sự cố |
| D-04 | Bình luận nội bộ (`is_internal`) | `comments` | **Nhạy cảm** | 3 | 2 | 2 | Ghi chú của kỹ thuật viên, employee không được thấy |
| D-05 | Thông tin người dùng (họ tên, email, phòng ban, vai trò) | `users`, `departments` | **Nhạy cảm** | 3 | 3 | 2 | Dữ liệu cá nhân; vai trò quyết định quyền truy cập, sai vai trò dẫn tới leo thang đặc quyền |
| D-06 | Mật khẩu băm (bcrypt) | `users.password_hash` | **Nhạy cảm** | 3 | 3 | 1 | Lộ băm cho phép dò mật khẩu ngoại tuyến; sửa băm = chiếm tài khoản |
| D-07 | Token đặt lại mật khẩu | `password_reset_tokens` | **Nhạy cảm** | 3 | 3 | 1 | Sở hữu token = chiếm tài khoản; sống ngắn |
| D-08 | Tệp đính kèm | `itdesk_uploads` (A-32) + bảng `attachments` | Nội bộ – có thể Nhạy cảm | 3 | 2 | 2 | Có thể chứa ảnh chụp màn hình, nhật ký, tài liệu nội bộ; tệp tải lên cũng là kênh đưa nội dung độc hại vào hệ thống |
| D-09 | Audit log (`audit_logs`) | `audit_logs` | **Nhạy cảm** | 2 | 3 | 2 | Bằng chứng điều tra sự cố; bị sửa/xóa thì mất khả năng truy vết; chứa IP, hành động của người dùng |
| D-10 | Log ứng dụng JSON | `itdesk_logs` (A-33) | Nội bộ | 2 | 3 | 2 | Nguồn dữ liệu cho Detect; cần giữ nguyên vẹn; không được chứa mật khẩu/token |
| D-11 | Danh mục, phòng ban | `categories`, `departments` | Nội bộ | 1 | 2 | 2 | Dữ liệu tham chiếu, ít nhạy cảm nhưng sai sẽ làm lệch phân công |
| D-12 | Khóa ký JWT, mật khẩu DB, mật khẩu seed | Tệp env, biến môi trường | **Nhạy cảm** | 3 | 3 | 3 | Lộ khóa JWT = giả mạo mọi tài khoản; lộ mật khẩu DB = truy cập toàn bộ dữ liệu |
| D-13 | Mã nguồn và cấu hình hệ thống | Repo Git, `docker/nginx` | Nội bộ | 2 | 3 | 2 | Cho biết cấu trúc và điểm yếu; sửa trái phép = cài mã độc |
| D-14 | Bản build front-end, trang đăng nhập | Nginx (A-04) | Công khai | 1 | 3 | 3 | Ai cũng tải được; nhưng bị thay đổi (toàn vẹn) hoặc ngừng phục vụ (sẵn sàng) thì ảnh hưởng toàn bộ người dùng |

## 3. Mức quan trọng của tài sản hạ tầng và phần mềm

| Mã tài sản | Tài sản | C | I | A | Điểm (C+I+A) | Lý do |
|---|---|---|---|---|---|---|
| A-06 | PostgreSQL (`itdesk-db-1`) | 3 | 3 | 3 | 9 | Chứa toàn bộ dữ liệu; role ứng dụng là superuser nên rủi ro lan rộng |
| A-31 | Volume `itdesk_pgdata` | 3 | 3 | 3 | 9 | Mất volume = mất toàn bộ dữ liệu (liên quan Recover) |
| A-05 | API Node.js (`itdesk-api-1`) | 3 | 3 | 3 | 9 | Nơi thực thi phân quyền, xác thực, nghiệp vụ |
| A-40 | Khóa ký JWT | 3 | 3 | 2 | 8 | Quyết định độ tin cậy của mọi phiên đăng nhập |
| A-36 | Tài khoản admin | 3 | 3 | 2 | 8 | Toàn quyền quản trị, xem ticket mật, đọc audit log |
| A-04 | Nginx / web (`itdesk-web-1`) | 2 | 3 | 3 | 8 | Điểm vào duy nhất, mặt tiếp xúc ngoài |
| A-33 | Volume `itdesk_logs` | 2 | 3 | 2 | 7 | Bằng chứng cho Detect/Respond |
| A-32 | Volume `itdesk_uploads` | 3 | 2 | 2 | 7 | Tệp người dùng, kênh upload |
| A-25 | Cổng 8080 | 2 | 2 | 3 | 7 | Cổng duy nhất mở ra ngoài |
| A-02 | Docker Engine | 2 | 3 | 3 | 8 | Nền tảng chạy mọi thành phần |
| A-01 | Máy chạy lab | 2 | 3 | 3 | 8 | Vật chứa toàn bộ lab |
| A-18…A-21 | Thư viện back-end (express, jsonwebtoken, multer, pg...) | 2 | 3 | 2 | 7 | Lỗ hổng thư viện ảnh hưởng trực tiếp lên API |

## 4. Xếp hạng ưu tiên bảo vệ tài sản (ID.AM-5)

Thứ hạng dựa trên tổng điểm C+I+A, ưu tiên thêm cho tài sản tiếp xúc trực tiếp với người dùng ngoài.

| Hạng | Tài sản | Điểm | Nhóm biện pháp ưu tiên (chuyển sang Protect) |
|---|---|---|---|
| 1 | CSDL PostgreSQL và volume `pgdata` (A-06, A-31) | 9 | Quyền tối thiểu cho role DB, truy vấn tham số hóa, sao lưu định kỳ |
| 2 | API Node.js: xác thực, phân quyền, nghiệp vụ (A-05) | 9 | Kiểm tra quyền theo vai trò, giới hạn tần suất, không lộ lỗi, WAF phía trước |
| 3 | Khóa JWT, mật khẩu băm, tài khoản admin (A-40, D-06, A-36) | 8–9 | JWT hạn ngắn, chính sách mật khẩu, khóa tài khoản, bảo vệ file env |
| 4 | Ticket mật và thông tin người dùng (D-02, D-05) | 8–9 | Kiểm soát truy cập theo đối tượng, ghi audit khi xem ticket mật |
| 5 | Điểm vào Nginx và cổng 8080 (A-04, A-25) | 7–8 | Header bảo mật, CORS chặt, WAF/ModSecurity |
| 6 | Audit log và log ứng dụng (D-09, D-10, A-33) | 7 | Bảo vệ toàn vẹn log, thu thập cho Detect |
| 7 | Tệp đính kèm và volume uploads (D-08, A-32) | 7 | Kiểm tra loại tệp/dung lượng, tên ngẫu nhiên, không thực thi tệp tải lên |
| 8 | Thư viện bên thứ ba (A-10…A-24) | 7 | Quản lý lỗ hổng, nâng cấp phiên bản (PR.IP-12) |
| 9 | Hạ tầng: Docker và máy chạy lab (A-01, A-02) | 8 | Ngoài phạm vi vá của đồ án; nhóm cô lập lab, không công bố ra Internet |
