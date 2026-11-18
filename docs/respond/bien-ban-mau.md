# BIÊN BẢN SỰ CỐ AN NINH THÔNG TIN — {{ID}}

> Hệ thống: **ITDesk – Helpdesk nội bộ (môi trường lab, dữ liệu giả)**. Mẫu theo NIST SP 800-61 Rev. 2 (mục 3.2.5, 3.4) và NIST CSF 1.1 (RS.RP-1, RS.AN-1, RS.MI-1, RS.MI-2, RS.CO-2, RS.IM-1).
> Số liệu ở mục 2, 4 do `node docker/respond/respond.mjs evidence {{ID}}` tạo lúc {{GENERATED}}; các ô `<...>` do người ứng phó điền.

## 1. Thông tin chung

| Mục | Nội dung |
|---|---|
| Mã sự cố | {{ID}} |
| Người lập biên bản | <họ tên, vai trò> |
| Người xử lý | <họ tên> |
| Thời điểm bắt đầu (sự kiện đầu tiên) | {{START}} |
| Thời điểm phát hiện / cảnh báo | <giờ nhận cảnh báo Telegram (GĐ4) hoặc tin "Fail2ban ĐÃ CHẶN IP"> |
| Thời điểm ngăn chặn (Fail2ban chặn IP) | {{BANNED}} |
| Thời gian từ sự kiện đầu tiên đến khi chặn | {{TTC}} giây |
| Thời điểm đóng sự cố | <giờ> |
| Loại sự cố (SP 800-61) | <ví dụ: Truy cập trái phép – dò mật khẩu / Tấn công ứng dụng web> |
| Mức độ | <Thấp / Trung bình / Cao / Nghiêm trọng> + lý do |
| Trạng thái | <Đã đóng / Đang theo dõi> |

## 2. Mô tả sự cố

<Tóm tắt 3–5 câu: chuyện gì xảy ra, phát hiện bằng cách nào, đã làm gì.>

| Chỉ số (tự động) | Giá trị |
|---|---|
| IP nguồn | `{{IP}}` |
| Yêu cầu qua WAF từ IP này | {{WAF_REQ}} |
| Yêu cầu bị ModSecurity chặn | {{WAF_BLOCKED}} |
| Yêu cầu bị từ chối do IP đã bị Fail2ban chặn | {{DENIED}} |
| Lần đăng nhập sai (`login_failed`) | {{LOGIN_FAILED}} |
| Tài khoản bị ứng dụng khóa (`account_locked`) | {{LOCKED}} |

## 3. Phạm vi ảnh hưởng (RS.AN-1, RS.AN-2)

| Câu hỏi | Trả lời |
|---|---|
| Tài sản liên quan (mã trong `docs/identify/asset-inventory.md`) | <...> |
| Tài khoản bị nhắm / bị ảnh hưởng | <...> |
| Có đăng nhập thành công từ IP nguồn? (kiểm tra `login_success` trong `evidence/app-events.jsonl`) | <Có / Không> |
| Dữ liệu bị đọc / sửa / xóa? | <...> |
| Ảnh hưởng tính sẵn sàng với người dùng hợp lệ | <...> |

## 4. Dòng thời gian (tự động)

{{TIMELINE}}

## 5. Hành động ứng phó theo 4 bước (NIST SP 800-61)

| Bước | Hành động đã làm | Ai / công cụ | Thời điểm |
|---|---|---|---|
| 1. Phát hiện và phân tích | <cảnh báo GĐ4 R1/R2/R3; đọc bằng chứng> | Detect + người trực | <...> |
| 2. Ngăn chặn | <Fail2ban tự chặn IP; ứng dụng tự khóa tài khoản; (nếu cần) `respond.mjs disable-user`> | Fail2ban, ứng dụng | {{BANNED}} |
| 3. Loại bỏ | <xác nhận không có phiên đăng nhập thành công; đổi mật khẩu tài khoản bị nhắm; kiểm tra không còn IP khác> | <...> | <...> |
| 4. Khôi phục | <`respond.mjs enable-user`; gỡ chặn sau bantime hoặc thủ công; theo dõi thêm> | <...> | <...> |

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

## 7. Liên lạc (RS.CO-2)

| Thời điểm | Gửi tới | Kênh | Nội dung |
|---|---|---|---|
| <...> | Nhóm vận hành | Telegram (bot GĐ4) | Cảnh báo R2/R3 hoặc R1 |
| <...> | Nhóm vận hành | Telegram (Fail2ban) | "Fail2ban ĐÃ CHẶN IP ..." |
| <...> | Người dùng bị nhắm | <email/điện thoại> | Thông báo tài khoản bị khóa, yêu cầu đổi mật khẩu |

## 8. Nguyên nhân gốc

<...>

## 9. Bài học và cải tiến (RS.IM-1, RS.IM-2)

| Điều làm tốt | Điều cần cải thiện | Hành động cải tiến | Người phụ trách | Hạn |
|---|---|---|---|---|
| <...> | <...> | <...> | <...> | <...> |

## 10. Xác nhận

| Vai trò | Họ tên | Ngày |
|---|---|---|
| Người lập | <...> | <...> |
| Người duyệt | <...> | <...> |
