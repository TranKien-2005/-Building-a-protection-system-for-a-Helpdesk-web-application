# Phân loại dữ liệu và mức quan trọng tài sản (ID.AM-5)

Mã tài sản `A-xx` tham chiếu [asset-inventory.md](asset-inventory.md). Ngày lập: 15/11/2026.

## 1. Thang phân loại

### 1.1 Mức nhạy cảm của dữ liệu

| Mức | Định nghĩa trong ITDesk | Ví dụ |
|---|---|---|
| **Công khai** | Lộ ra không gây hại; có thể xem khi chưa đăng nhập | Trang đăng nhập, mã JS/CSS của bản build, `/api/health` |
| **Nội bộ** | Chỉ người đã đăng nhập trong công ty được xem; lộ ra gây hại nhỏ đến vừa | Danh mục, phòng ban, ticket thường, bình luận công khai |
| **Nhạy cảm** | Chỉ một nhóm người cụ thể được xem; lộ ra gây hại lớn (riêng tư, tài chính, chiếm quyền) | Ticket mật, bình luận nội bộ, băm mật khẩu, bí mật cấu hình, audit log |

### 1.2 Mức quan trọng theo C-I-A

| Mức | Bảo mật (C) | Toàn vẹn (I) | Sẵn sàng (A) |
|---|---|---|---|
| **Cao** | Lộ ra dẫn đến chiếm quyền, lộ dữ liệu cá nhân/nhân sự | Bị sửa dẫn đến sai quyết định, mất chứng cứ hoặc leo thang quyền | Mất thì toàn bộ hệ thống dừng hoặc không khôi phục được |
| **Trung bình** | Lộ ra gây hại trong phạm vi một phòng ban | Bị sửa gây nhầm lẫn nhưng phát hiện và sửa được | Mất làm gián đoạn một phần, khôi phục trong vài giờ |
| **Thấp** | Thông tin đã công khai hoặc vô hại | Bị sửa ít ảnh hưởng | Mất gần như không ảnh hưởng nghiệp vụ |

Quy ước: dữ liệu giả của lab được đánh giá **như thể là dữ liệu thật** của một doanh nghiệp, để kết quả có ý nghĩa cho bài đánh giá.

## 2. Phân loại tài sản dữ liệu

| # | Dữ liệu | Nơi lưu | Phân loại | C | I | A | Lý do |
|---|---|---|---|---|---|---|---|
| D-01 | **Ticket mật** (`is_confidential = true`) cùng bình luận và tệp đính kèm của nó | `tickets`, `comments`, `attachments` (A-42, A-43) | Nhạy cảm | **Cao** | **Cao** | Trung bình | Nội dung về lương, nhân sự nghỉ việc, sự cố bảo mật, mất thiết bị. Lộ ra vi phạm quyền riêng tư; bị sửa làm sai lệch điều tra. Mất tạm thời vẫn xử lý được bằng kênh khác |
| D-02 | **Băm mật khẩu** (bcrypt) | `users.password_hash` (A-42) | Nhạy cảm | **Cao** | **Cao** | Trung bình | Lộ ra cho phép bẻ khóa ngoại tuyến (mật khẩu demo dùng chung càng dễ). Bị sửa thì kẻ tấn công đặt được mật khẩu của người khác, kể cả admin |
| D-03 | **Bí mật cấu hình**: `JWT_SECRET`, `POSTGRES_PASSWORD`, `SEED_PASSWORD` | `backend/.env.*` (A-36), biến môi trường container | Nhạy cảm | **Cao** | **Cao** | **Cao** | Có `JWT_SECRET` là tự ký được token admin; có mật khẩu DB (role superuser) là toàn quyền CSDL. Mất hoặc sai thì api không khởi động được |
| D-04 | **Token đặt lại mật khẩu** | `password_reset_tokens` (chỉ lưu băm), log `mail_mock` (A-44) | Nhạy cảm | **Cao** | Trung bình | Thấp | Token gốc xuất hiện trong log; ai đọc được log trong 30 phút có thể đổi mật khẩu người khác |
| D-05 | **Thông tin người dùng**: email, họ tên, vai trò, phòng ban, trạng thái khóa, lần đăng nhập cuối | `users` (A-42) | Nội bộ (vai trò và trạng thái khóa: Nhạy cảm) | Trung bình | **Cao** | Trung bình | Email và họ tên là dữ liệu cá nhân, giúp dò tài khoản hoặc lừa đảo. Cột `role` bị sửa thì leo thang quyền; `is_active`/`locked_until` bị sửa thì vô hiệu hóa biện pháp khóa |
| D-06 | **Audit log** | `audit_logs` (A-42) | Nhạy cảm | Trung bình | **Cao** | Trung bình | Chứa IP, user agent, hành động của từng người. Là chứng cứ cho Detect/Respond: bị xóa hoặc sửa thì mất dấu vết sự cố |
| D-07 | **Log ứng dụng** `app.log` và log container | A-44, A-45 | Nhạy cảm | Trung bình | **Cao** | Trung bình | Như D-06, kèm token đặt lại mật khẩu (D-04) và email trong sự kiện đăng nhập sai. Không xoay vòng nên có thể đầy ổ đĩa |
| D-08 | **Tệp đính kèm** (ticket thường) | A-43 và `attachments` | Nội bộ | Trung bình | Trung bình | Trung bình | Ảnh chụp màn hình, báo cáo, nhật ký lỗi có thể lộ thông tin nội bộ. Tệp độc hại tải lên là rủi ro cho người tải về |
| D-09 | **Ticket thường và bình luận công khai** | `tickets`, `comments` | Nội bộ | Trung bình | **Cao** | **Cao** | Đây là dữ liệu nghiệp vụ chính: bị sửa trạng thái/người được giao làm sai luồng xử lý và SLA; mất thì bộ phận IT không biết việc cần làm |
| D-10 | **Bình luận nội bộ** (`is_internal = true`) | `comments` | Nhạy cảm | **Cao** | Trung bình | Thấp | Ghi chú kỹ thuật chỉ dành cho agent/admin; người yêu cầu không được thấy |
| D-11 | **Danh mục, phòng ban** | `categories`, `departments` | Nội bộ | Thấp | Trung bình | Trung bình | Ít nhạy cảm; bị sửa ảnh hưởng phân loại và phạm vi phòng ban của agent |
| D-12 | **JWT đang lưu ở trình duyệt** | `sessionStorage` của trình duyệt | Nhạy cảm | **Cao** | Trung bình | Thấp | Ai lấy được token là đăng nhập thay chủ token đến khi hết hạn (baseline 30 ngày, hardened 30 phút) |
| D-13 | **Mã nguồn và lược đồ CSDL** | A-34, A-37 | Nội bộ | Trung bình | **Cao** | Trung bình | Lộ ra giúp kẻ tấn công tìm lỗi nhanh hơn; bị sửa là chèn mã độc vào bản build |
| D-14 | **Trang công khai và tài nguyên tĩnh** (login, JS/CSS) | A-04 | Công khai | Thấp | **Cao** | **Cao** | Không bí mật, nhưng bị sửa (chèn script) sẽ đánh cắp mật khẩu của mọi người dùng; không truy cập được thì cả hệ thống dừng |
| D-15 | **Tài liệu API** Swagger | `/api/docs` (A-05) | Nội bộ | Trung bình | Thấp | Thấp | Ở baseline mở cho mọi người, giúp kẻ tấn công liệt kê endpoint |

## 3. Mức quan trọng của tài sản hệ thống

Mức C-I-A của mỗi tài sản lấy theo dữ liệu quan trọng nhất mà nó chứa hoặc xử lý.

| Mã | Tài sản | Dữ liệu chứa / xử lý | C | I | A | Ghi chú |
|---|---|---|---|---|---|---|
| A-06 + A-42 | `db` + volume `itdesk_pgdata` | D-01, D-02, D-05, D-06, D-09, D-10, D-11 | **Cao** | **Cao** | **Cao** | Nơi tập trung gần như toàn bộ dữ liệu; role `itdesk` là superuser |
| A-05 | `api` | Xử lý mọi dữ liệu, giữ D-03 trong biến môi trường | **Cao** | **Cao** | **Cao** | Thực thi xác thực, phân quyền; lỗi ở đây ảnh hưởng mọi dữ liệu |
| A-36 | File `.env.*` | D-03 | **Cao** | **Cao** | **Cao** | Chỉ có trên máy lab, không có trong Git |
| A-04 | `web` (nginx) | D-14, chuyển tiếp mọi request | Thấp | **Cao** | **Cao** | Điểm vào duy nhất (A-38) |
| A-44 + A-45 | Volume `itdesk_logs`, log container | D-04, D-07 | Trung bình | **Cao** | Trung bình | Chứng cứ cho Detect/Respond |
| A-43 | Volume `itdesk_uploads` | D-01 (phần tệp), D-08 | **Cao** | Trung bình | Trung bình | Chứa tệp của ticket mật |
| A-01, A-02 | Máy lab, Docker Desktop | Tất cả | **Cao** | **Cao** | **Cao** | Ai có quyền trên máy là đọc được mọi volume và `docker inspect` lộ bí mật |
| A-50 | Role PostgreSQL `itdesk` | D-01 đến D-11 | **Cao** | **Cao** | Trung bình | Quyền superuser vượt nhu cầu của API |
| A-46 | Tài khoản admin | Quyền trên mọi dữ liệu ứng dụng | **Cao** | **Cao** | Trung bình | |
| A-47, A-48 | Tài khoản agent, employee | Dữ liệu trong phạm vi | Trung bình | Trung bình | Thấp | |
| A-34, A-35 | Mã nguồn, cấu hình hạ tầng | D-13 | Trung bình | **Cao** | Trung bình | |
| A-13 đến A-33 | Thư viện | Chạy cùng quyền của A-04/A-05 hoặc trong trình duyệt | Trung bình | **Cao** | Trung bình | Lỗ hổng thư viện (`npm audit`) đi thẳng vào tài sản chứa nó |
| A-03 | Mạng `itdesk_default` | Lưu lượng không mã hóa giữa web, api, db | Trung bình | Trung bình | **Cao** | |

## 4. Xếp hạng ưu tiên bảo vệ (ID.AM-5)

Điểm = C + I + A với Cao = 3, Trung bình = 2, Thấp = 1. Khi bằng điểm, ưu tiên tài sản có C = Cao và tài sản lộ ra ngoài nhiều hơn.

| Hạng | Tài sản | C-I-A | Điểm | Lý do ưu tiên | Biện pháp dự kiến (giai đoạn) |
|---|---|---|---|---|---|
| 1 | `db` + `itdesk_pgdata` (A-06, A-42) | Cao-Cao-Cao | 9 | Chứa toàn bộ dữ liệu nhạy cảm; một điểm hỏng là mất hết | Tách role quyền tối thiểu (Protect), sao lưu `pg_dump` định kỳ (Recover) |
| 2 | Bí mật cấu hình (A-36, A-51 đến A-53) | Cao-Cao-Cao | 9 | Lộ `JWT_SECRET` hoặc mật khẩu DB là mất toàn bộ quyền kiểm soát | Thay secret giữ chỗ, quy trình quản lý bí mật (Protect) |
| 3 | `api` (A-05) | Cao-Cao-Cao | 9 | Thực thi xác thực và phân quyền cho mọi dữ liệu | Rà soát và vá code, rate limit, header (Protect); audit log (Detect) |
| 4 | Máy lab và Docker (A-01, A-02) | Cao-Cao-Cao | 9 | Kiểm soát máy là kiểm soát mọi container | Tắt container ngoài dự án đang mở cổng (`itdesk-pg`), giới hạn người dùng máy |
| 5 | Tài khoản admin và role `itdesk` (A-46, A-50) | Cao-Cao-Trung bình | 8 | Đích leo thang quyền | Khóa tài khoản, mật khẩu mạnh (Protect); cảnh báo đổi vai trò (Detect) |
| 6 | `web` (A-04) và cổng 8080 (A-38) | Thấp-Cao-Cao | 7 | Bề mặt tấn công duy nhất từ ngoài | Đặt WAF phía trước (Protect), Fail2ban (Respond) |
| 7 | Log và audit log (A-44, A-45, bảng `audit_logs`) | Trung bình-Cao-Trung bình | 7 | Chứng cứ cho Detect/Respond; đang chứa token đặt lại mật khẩu | Gửi cảnh báo (Detect), sao lưu, hạn chế ghi dữ liệu nhạy cảm vào log |
| 8 | `itdesk_uploads` (A-43) | Cao-Trung bình-Trung bình | 7 | Chứa tệp của ticket mật | Kiểm tra tệp tải lên (Protect), sao lưu (Recover) |
| 9 | Mã nguồn, cấu hình hạ tầng (A-34, A-35) | Trung bình-Cao-Trung bình | 7 | Toàn vẹn của bản build | Kiểm soát thay đổi bằng Git |
| 10 | Thư viện (A-13 đến A-33) | Trung bình-Cao-Trung bình | 7 | Có lỗ hổng đã biết (`npm audit`) | Quản lý lỗ hổng, nâng cấp (Protect, PR.IP-12) |
| 11 | Mạng `itdesk_default` (A-03) | Trung bình-Trung bình-Cao | 7 | Lưu lượng nội bộ không mã hóa; chỉ khai thác được khi đã vào máy lab | Giữ không publish cổng 4000/5432 |
| 12 | Tài khoản agent/employee (A-47, A-48) | Trung bình-Trung bình-Thấp | 5 | Thiệt hại giới hạn trong phạm vi vai trò | Chính sách mật khẩu, khóa tài khoản |
