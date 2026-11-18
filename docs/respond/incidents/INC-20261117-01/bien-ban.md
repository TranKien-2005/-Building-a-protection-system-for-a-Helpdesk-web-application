# BIÊN BẢN SỰ CỐ AN NINH THÔNG TIN — INC-20261117-01

> Hệ thống: **ITDesk – Helpdesk nội bộ (môi trường lab, dữ liệu giả)**. Mẫu theo NIST SP 800-61 Rev. 2 (mục 3.2.5, 3.4) và NIST CSF 1.1 (RS.RP-1, RS.AN-1, RS.MI-1, RS.MI-2, RS.CO-2, RS.IM-1).
> Số liệu ở mục 2, 4 do `node docker/respond/respond.mjs evidence INC-20261117-01` tạo lúc 21:17:53 17/11/2026; các ô `<...>` do người ứng phó điền.

## 1. Thông tin chung

| Mục | Nội dung |
|---|---|
| Mã sự cố | INC-20261117-01 |
| Người lập biên bản | Nhóm thực hiện (vai trò: trực ứng phó sự cố) |
| Người xử lý | Quản trị viên lab (`admin@itdesk.local`) + Fail2ban (tự động) |
| Thời điểm bắt đầu (sự kiện đầu tiên) | 21:16:38 17/11/2026 |
| Thời điểm phát hiện / cảnh báo | 21:16:48 17/11/2026: cảnh báo R2 "Dò mật khẩu" (trễ 619 ms) và R3 "Tài khoản bị khóa" (trễ 698 ms) của GĐ4 |
| Thời điểm ngăn chặn (Fail2ban chặn IP) | 21:16:48 17/11/2026 |
| Thời gian từ sự kiện đầu tiên đến khi chặn | 10,1 giây (lần sai thứ 5 lúc 21:16:47.620 → chặn lúc 21:16:48.140: **0,52 giây**; yêu cầu đầu tiên bị từ chối 21:16:49) |
| Thời điểm đóng sự cố | 21:17:30 17/11/2026 (sau khi mở khóa tài khoản và gỡ chặn IP) |
| Loại sự cố (SP 800-61) | Cố gắng truy cập trái phép: dò mật khẩu đăng nhập (brute force) vào tài khoản người dùng |
| Mức độ | **Trung bình**: nhắm vào tài khoản thật của hệ thống, nhưng bị chặn tự động trước khi đăng nhập được; không mất dữ liệu |
| Trạng thái | Đã đóng |

## 2. Mô tả sự cố

Lúc 21:16:38, một máy trong mạng lab (`172.19.0.8`, container "máy kiểm thử") gửi liên tiếp các yêu cầu đăng nhập sai mật khẩu vào tài khoản `employee4@itdesk.local`, khoảng 2 giây/lần. Ở lần sai thứ 5 (21:16:47), ứng dụng tự khóa tài khoản 15 phút. Fail2ban (jail `itdesk-login`) đạt ngưỡng 5 lần/300 giây và chặn IP sau 0,52 giây. Bộ phát hiện GĐ4 phát cảnh báo R2 và R3 cùng lúc. Từ 21:16:49, mọi yêu cầu của IP này, kể cả yêu cầu hợp lệ `/api/health`, đều nhận HTTP 403 từ WAF. Sau khi xác nhận không có đăng nhập thành công, quản trị viên mở khóa tài khoản và gỡ chặn IP.

| Chỉ số (tự động) | Giá trị |
|---|---|
| IP nguồn | `172.19.0.8` |
| Yêu cầu qua WAF từ IP này | 10 |
| Yêu cầu bị ModSecurity chặn | 0 |
| Yêu cầu bị từ chối do IP đã bị Fail2ban chặn | 5 |
| Lần đăng nhập sai (`login_failed`) | 5 |
| Tài khoản bị ứng dụng khóa (`account_locked`) | 1 |

## 3. Phạm vi ảnh hưởng (RS.AN-1, RS.AN-2)

| Câu hỏi | Trả lời |
|---|---|
| Tài sản liên quan (mã trong `docs/identify/asset-inventory.md`) | A-05 `itdesk-api-1` (xác thực), A-06 `itdesk-db-1` (bảng `users`, `audit_logs`), WAF `itdesk-waf-1` (điểm chặn) |
| Tài khoản bị nhắm / bị ảnh hưởng | `employee4@itdesk.local` (id 8, vai trò employee, dữ liệu giả): bị khóa tạm 21:16:47 → 21:17:29 |
| Có đăng nhập thành công từ IP nguồn? (kiểm tra `login_success` trong `evidence/app-events.jsonl`) | **Không** (0 sự kiện `login_success` từ `172.19.0.8`) |
| Dữ liệu bị đọc / sửa / xóa? | Không: IP nguồn không có phiên đăng nhập nên không gọi được API cần xác thực |
| Ảnh hưởng tính sẵn sàng với người dùng hợp lệ | Chủ tài khoản `employee4` không đăng nhập được trong 42 giây (bị khóa). Người dùng khác không bị ảnh hưởng: máy host (`172.19.0.1`) vẫn truy cập bình thường (HTTP 200) trong lúc IP nguồn bị chặn |

## 4. Dòng thời gian (tự động)

| Thời điểm (giờ VN) | Giai đoạn | Sự kiện |
|---|---|---|
| 21:16:38 17/11/2026 | Phát hiện | Yêu cầu đầu tiên từ 172.19.0.8 được WAF ghi nhận (POST /api/auth/login) |
| 21:16:38 17/11/2026 | Phát hiện | Đăng nhập sai đầu tiên vào employee4@itdesk.local (id 8), lý do bad_password |
| 21:16:47 17/11/2026 | Ngăn chặn (ứng dụng) | Ứng dụng khóa tài khoản employee4@itdesk.local (id 8) |
| 21:16:48 17/11/2026 | Ngăn chặn (Fail2ban) | Fail2ban chặn 172.19.0.8 (jail itdesk-login) |
| 21:16:48 17/11/2026 | Phát hiện (cảnh báo GĐ4) | R2 - Dò mật khẩu đăng nhập [CAO], độ trễ 619 ms |
| 21:16:48 17/11/2026 | Phát hiện (cảnh báo GĐ4) | R3 - Tài khoản bị khóa [CAO], độ trễ 698 ms |
| 21:16:49 17/11/2026 | Ngăn chặn (Fail2ban) | Yêu cầu đầu tiên của 172.19.0.8 bị từ chối bởi danh sách chặn (tổng 5 yêu cầu bị từ chối) |
| 21:17:29 17/11/2026 | Khôi phục | admin@itdesk.local (id 1) mở khóa tài khoản employee4@itdesk.local (id 8) (từ IP 172.19.0.1) |
| 21:17:30 17/11/2026 | Khôi phục | Gỡ chặn 172.19.0.8 (jail itdesk-login) |

## 5. Hành động ứng phó theo 4 bước (NIST SP 800-61)

| Bước | Hành động đã làm | Ai / công cụ | Thời điểm |
|---|---|---|---|
| 1. Phát hiện và phân tích (RS.AN-1) | Nhận cảnh báo R2 + R3 của GĐ4. Chạy `respond.mjs status`: jail `itdesk-login` đang chặn `172.19.0.8`. Đọc log: 5 lần `login_failed` (`bad_password`) vào cùng một tài khoản, 0 lần `login_success` | Bộ phát hiện GĐ4, `respond.mjs status` | 21:16:48 – 21:17:00 |
| 2. Ngăn chặn (RS.MI-1) | **Tự động:** ứng dụng khóa `employee4` 15 phút (21:16:47.62); Fail2ban ghi `deny 172.19.0.8;` vào danh sách chặn của WAF, WAF tự nạp lại (21:16:48.14). Không cần vô hiệu hóa tài khoản thủ công vì không có đăng nhập thành công | Ứng dụng, Fail2ban, WAF | 21:16:47 – 21:16:49 |
| 3. Loại bỏ (RS.MI-2) | Xác nhận không có phiên hợp lệ nào của IP nguồn (không có `login_success`, không có JWT được cấp), không có IP khác đang dò mật khẩu (`status`: jail chỉ có 1 IP). Thu bằng chứng bằng `respond.mjs evidence`. (Nếu là môi trường thật: liên hệ chủ tài khoản, yêu cầu đổi mật khẩu.) | Người trực, `respond.mjs evidence` | 21:17:00 – 21:17:29 |
| 4. Khôi phục | `respond.mjs enable-user employee4@itdesk.local` (mở khóa, HTTP 200) lúc 21:17:29; `respond.mjs unban 172.19.0.8` lúc 21:17:30 (trong lab gỡ sớm để diễn tập; mặc định Fail2ban tự gỡ sau 600 giây) | Quản trị viên | 21:17:29 – 21:17:30 |

## 6. Bằng chứng (RS.AN-3)

Thư mục `evidence/` cạnh biên bản này (đã lọc: không có header `Authorization`, token, mật khẩu):

| Tệp | Nội dung |
|---|---|
| `fail2ban.log` | Các dòng Found / Ban / Unban của IP |
| `waf-audit.jsonl` | Giao dịch WAF của IP (thời gian, URI, mã trả về, Rule ID) |
| `waf-denied.log` | Nginx từ chối IP theo danh sách chặn + lần nạp lại danh sách |
| `app-events.jsonl` | Sự kiện ứng dụng của IP (`login_failed`, `account_locked`, ...) |
| `audit_logs.csv` | Bản ghi `audit_logs` (CSDL) của IP |
| `summary.json` | Chỉ số tổng hợp |
| `detect-alerts.jsonl` | Cảnh báo GĐ4 (R2, R3) kèm độ trễ, ghi bởi `detect.mjs --out` |
| `attack-console.txt` | Kết quả phía máy kiểm thử: 5 lần 401, sau đó 403 |
| `status-after-ban.txt`, `recovery-console.txt` | Trạng thái Fail2ban/WAF sau khi chặn; lệnh mở khóa và gỡ chặn |

## 7. Liên lạc (RS.CO-2)

| Thời điểm | Gửi tới | Kênh | Nội dung |
|---|---|---|---|
| 21:16:48 | Nhóm vận hành | Bộ phát hiện GĐ4 (lần chạy này ở chế độ `--dry-run`, chỉ ghi console/tệp; khi chạy thường gửi Telegram) | Cảnh báo R2 "Dò mật khẩu đăng nhập", R3 "Tài khoản bị khóa" |
| 21:16:48 | Nhóm vận hành | Telegram (action `itdesk-telegram` của Fail2ban) | "Fail2ban ĐÃ CHẶN IP 172.19.0.8 – Dò mật khẩu đăng nhập (5 lần vi phạm), thời hạn 600 giây" |
| 21:17:30 | Nhóm vận hành | Telegram (Fail2ban) | "Fail2ban gỡ chặn IP 172.19.0.8" |
| (môi trường thật) | Chủ tài khoản `employee4` | Email/điện thoại | Thông báo tài khoản bị dò mật khẩu và bị khóa tạm; đề nghị đổi mật khẩu |

## 8. Nguyên nhân gốc

Tài khoản dùng mật khẩu đăng nhập đơn lẻ (chưa có MFA), và API `/api/auth/login` mở cho mọi máy trong mạng. Đây là điều kiện để ai cũng thử đoán mật khẩu được. Nguồn sự cố là máy kiểm thử của nhóm (diễn tập có chủ đích trong lab). Các lớp phòng thủ hoạt động đúng thiết kế: khóa tài khoản (GĐ3b), cảnh báo (GĐ4), chặn IP (GĐ5).

## 9. Bài học và cải tiến (RS.IM-1, RS.IM-2)

| Điều làm tốt | Điều cần cải thiện | Hành động cải tiến | Người phụ trách | Hạn |
|---|---|---|---|---|
| Chặn tự động 0,52 giây sau khi đạt ngưỡng; người dùng khác không bị ảnh hưởng | Kẻ tấn công vẫn khóa được tài khoản của người khác (từ chối dịch vụ với chủ tài khoản) | Xem xét khóa theo cặp (IP, tài khoản) hoặc CAPTCHA thay vì khóa cứng tài khoản | Bạn A | Hướng phát triển |
| Cảnh báo GĐ4 và chặn GĐ5 dùng cùng ngưỡng nên khớp thời điểm | Tấn công phân tán (nhiều IP, mỗi IP < 5 lần) không bị chặn theo IP | Thêm jail đếm theo tài khoản bị nhắm; jail `recidive` chặn lâu hơn với IP tái phạm | Bạn B | Hướng phát triển |
| Bằng chứng thu tự động, đã lọc token/header | Máy host bị coi là một IP (`172.x.0.1`) nên dễ tự chặn chính mình khi thử nghiệm | Ghi rõ cách gỡ chặn (`respond.mjs unban`) trong quy trình; triển khai thật cần IP client thật | Nhóm | Đã ghi trong tài liệu |
| Có quy trình 4 bước và mẫu biên bản | Chưa có MFA | Bổ sung MFA cho tài khoản admin/agent | Nhóm | Hướng phát triển |

## 10. Xác nhận

| Vai trò | Họ tên | Ngày |
|---|---|---|
| Người lập | <điền tên thành viên> | 17/11/2026 |
| Người duyệt | <điền tên thành viên> | 17/11/2026 |
