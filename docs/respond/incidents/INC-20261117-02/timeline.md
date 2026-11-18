# Dòng thời gian INC-20261117-02

Tạo tự động bởi `respond.mjs evidence` lúc 21:23:49 17/11/2026.

| Thời điểm (giờ VN) | Giai đoạn | Sự kiện |
|---|---|---|
| 21:23:29 17/11/2026 | Phát hiện | Yêu cầu đầu tiên từ 172.19.0.8 được WAF ghi nhận (GET /api/tickets?q=%27%20OR%201%3D1--) |
| 21:23:29 17/11/2026 | Ngăn chặn (WAF) | WAF chặn 7 yêu cầu, luật: 942100, 942190, 942270, 942360, 941100, 941110, 941160, 941390, 930100, 930110, 930120, 932160, 942350, 941120 |
| 21:23:34 17/11/2026 | Ngăn chặn (Fail2ban) | Fail2ban chặn 172.19.0.8 (jail itdesk-waf) |
| 21:23:40 17/11/2026 | Ngăn chặn (Fail2ban) | Yêu cầu đầu tiên của 172.19.0.8 bị từ chối bởi danh sách chặn (tổng 3 yêu cầu bị từ chối) |
| 21:23:45 17/11/2026 | Khôi phục | Gỡ chặn 172.19.0.8 (jail itdesk-waf) |
