# Dòng thời gian INC-20261117-01

Tạo tự động bởi `respond.mjs evidence` lúc 21:17:53 17/11/2026.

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
