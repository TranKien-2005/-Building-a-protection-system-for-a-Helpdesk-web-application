# Ảnh minh họa chương 4 (Identify) — chụp 15/11/2026

| Tệp | Hình | Nguồn |
|---|---|---|
| `hinh-4-1-docker-compose-ps.png` | 4.1 | Kết quả thật của `docker compose --env-file backend/.env.baseline ps` (baseline) |
| `hinh-4-2a/2b-nmap-*.png` | 4.2 | `scans/{baseline,hardened}/nmap-*.txt` |
| `hinh-4-3a/3b/3c-zap-*.png` | 4.3 | Báo cáo HTML của ZAP: web baseline, web hardened, API baseline |
| `hinh-4-4a/4b-npm-audit-*.png` | 4.4 | `scans/npm-audit-{backend,frontend}.txt` (phần cuối) |
| `hinh-4-5-d5-baseline-hardened.png` | 4.5 | Mục D5 trong `scans/*/checks.json` |
| `hinh-4-6-ma-tran-nhiet.png` | 4.6 | Dựng lại từ `risk-register.md` mục 2 |
| `hinh-4-7-swagger-baseline.png` | 4.7 | `http://localhost:8080/api/docs/` ở baseline (chưa có bản hardened) |

Ảnh dòng lệnh là bản dựng lại từ đầu ra thật (không phải ảnh chụp cửa sổ terminal). Nếu giảng viên yêu cầu ảnh chụp trực tiếp, chạy lại lệnh và chụp đè lên cùng tên tệp.

# Ảnh minh họa chương 5.1 (WAF) — chụp 16–17/11/2026

Quy tắc tên: `hinh-5-<số hình>-<mô tả>.png`, số = số Hình trong `05-protect-waf.md`.

| Tệp | Hình | Nội dung |
|---|---|---|
| `hinh-5-1-bat-waf.png` | 5.1 | Bật WAF: `waf` giữ cổng 8080 |
| `hinh-5-2-khong-waf-lot.png` | 5.2 | Chưa có WAF: A-SQLI2 → 200 |
| `hinh-5-3-waf-chan-403.png` | 5.3 | Có WAF: A-SQLI2 → 403, Rule ID |
| `hinh-5-4-ba-ket-qua.png` | 5.4 | Ba kiểu kết quả (ModSecurity, Nginx, lọt) — trạng thái trước vá GĐ3b |
| `hinh-5-5-audit-log-de-doc.png` | 5.5 | Audit log dạng dễ đọc |
| `hinh-5-6-audit-log-json-tho.png` | 5.6 | Trường chính của audit log JSON |
| `hinh-5-7-functional-26-ca.png` | 5.7 | 26 ca hợp lệ, 0 chặn nhầm |
| `hinh-5-8-giao-dien-qua-waf.png` | 5.8 | Giao diện qua WAF |
| `hinh-5-9-giao-dien-bi-chan.png` | 5.9 | Giao diện khi bị WAF chặn |
| `hinh-5-10-log-yeu-cau-trinh-duyet.png` | 5.10 | Log WAF của yêu cầu từ trình duyệt |
| `hinh-5-11-detection-21-ca.png` | 5.11 (chưa chèn vào chương) | Chạy đủ 21 ca, sau vá GĐ3b |
| `hinh-5-12-detectiononly.png` | 5.12 (chưa chèn vào chương) | WAF `DetectionOnly` |
| `hinh-5-13-paranoia2-chan-nham.png` | 5.13 (chưa chèn vào chương) | Paranoia 2 chặn nhầm |
| `hinh-5-14-latency.png` | 5.14 (chưa chụp) | Độ trễ |

# Ảnh minh họa chương 5.2 (vá code) — chụp 17/11/2026

Số hình đánh theo thứ tự xuất hiện trong `05-protect-code.md`.

| Tệp | Hình | Nội dung | Mục |
|---|---|---|---|
| `hinh-5-15-db-vai-tro.png` | 5.15 | Vai trò DB quyền tối thiểu | 5.2.2 |
| `hinh-5-16-db-bi-tu-choi.png` | 5.16 | Thao tác trái phép bị từ chối | 5.2.2 |
| `hinh-5-17-khoa-423-429.png` | 5.17 | 401 → 423 → 429 | 5.2.2 |
| `hinh-5-18-khoa-423-429-web.png` | 5.18 | Giao diện báo tài khoản bị khóa | 5.2.2 |
| `hinh-5-19-upl2-415.png` | 5.19 | A-UPL2 trả 415 | 5.2.3 |
| `hinh-5-20-upload-rejected.png` | 5.20 | Audit log `upload_rejected` | 5.2.3 |
| `hinh-5-21-header-csp.png` | 5.21 | Header CSP của trang tĩnh | 5.2.4 |
| `hinh-5-22-giao-dien-sau-csp.png` | 5.22 | Giao diện sau khi bật CSP | 5.2.4 |
| `hinh-5-23-npm-audit.png` | 5.23 | `npm audit` backend: trước (10) và sau (1, `zod`) | 5.2.4 |
| `hinh-5-24-zap-sau.png` | 5.24 | Báo cáo ZAP sau vá | 5.2.5 |
| `hinh-5-25-bang-truoc-sau.png` | 5.25 | Bảng so sánh trước/sau | 5.2.5 |
| `hinh-5-26-baseline-kiem-nhanh.png` | 5.26 | Kiểm nhanh baseline sau vá | 5.2.5 |
| `hinh-5-15a-npm-audit-truoc.png` | — | **SAI NỘI DUNG (ảnh trang Facebook), không dùng; thay hoặc xóa** | — |

# Ảnh minh họa chương 6 (Detect) — chụp 17/11/2026

Số hình theo thứ tự xuất hiện trong `06-detect.md`. Hai ảnh Telegram đã được cắt, chỉ giữ khung chat (bỏ danh sách chat bên trái).

| Tệp | Hình | Nội dung |
|---|---|---|
| `hinh-6-1-audit-logs-ung-dung.png` | 6.1 | Thống kê sự kiện trong `audit_logs` |
| `hinh-6-2-telegram-r7-r5.png` | 6.2 | Telegram: cảnh báo R7 và R5 (2 tin) |
| `hinh-6-3-telegram-r2-r3.png` | 6.3 | Telegram: cảnh báo R2 và R3 |
| `hinh-6-4-kiem-thu-14-14.png` | 6.4 | 14 kiểm thử đơn vị đạt |
| `hinh-6-5-detect-hai-cua-so.png` | 6.5 | Hai cửa sổ: tạo sự kiện và bộ phát hiện |
| `hinh-6-6-do-tre.png` | 6.6 | Bảng độ trễ cảnh báo |

