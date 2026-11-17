# Ảnh chụp màn hình THẬT cần chụp — GĐ3a (WAF)

Các ảnh dựng lại từ văn bản (Hình 5.1–5.5 bản cũ) đã bị xóa vì không phải ảnh chụp thật và số liệu đã lỗi thời. Cần chụp trực tiếp từ màn hình theo danh sách dưới, lưu vào `docs/report/images/` đúng tên gợi ý.

**Quy tắc đặt tên ảnh (thống nhất toàn chương 5):** `hinh-5-<số hình>-<mô tả>.png`, trong đó **số = số Hình trong báo cáo**. Chương 5.1 (WAF) dùng Hình 5.1–5.14, chương 5.2 (vá code) dùng Hình 5.15–5.26 (xem `screenshots-3b-can-chup.md`). Ảnh tùy chọn không có số hình dùng `hinh-5-opt-*`.

**Chuẩn bị chung:** mở Docker Desktop (đang chạy), terminal rộng ≥ 160 cột, cỡ chữ đủ đọc; ở thư mục `D:\An Ninh Mang\itdesk`. Dùng cấu hình **hardened + WAF On, paranoia 1** (trừ khi ghi khác):

```
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
```

Chụp cả cửa sổ có thanh tiêu đề và đồng hồ hệ thống nếu được (để đối chiếu ngày giờ). Ở hardened, chờ hơn 1 phút giữa các lần chạy script có đăng nhập (rate limit 10 lần/phút).

| # | Tên tệp gợi ý | Cửa sổ | Lệnh / thao tác | Nội dung cần thấy trong ảnh |
|---|---|---|---|---|
| 1 | `hinh-5-1-bat-waf.png` | Terminal (PowerShell/Git Bash) | `docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened ps` | 4 container `db`, `api`, `web`, `waf`; `waf` trạng thái `healthy` và cổng `0.0.0.0:8080->8080`; `web` chỉ `8080/tcp` (không publish ra host) |
| 2 | `hinh-5-opt-waf-khoi-dong.png` | Terminal | `docker logs itdesk-waf-1 2>&1 \| findstr /i "ModSecurity-nginx libmodsecurity"` (PowerShell: `docker logs itdesk-waf-1 2>&1 \| Select-String "ModSecurity"`) | Dòng `ModSecurity-nginx v1.0.4 (rules loaded inline/local/remote: 0/856/0)` và `libmodsecurity3 version 3.0.17` |
| 3 | `hinh-5-3-waf-chan-403.png` | Terminal | `curl.exe -i "http://localhost:8080/api/tickets?q=%27%20OR%201%3D1--"` rồi `curl.exe -i http://localhost:8080/api/health` | Yêu cầu SQLi: `HTTP/1.1 403 Forbidden` (trang nginx). Yêu cầu hợp lệ: `HTTP/1.1 200 OK` và JSON `status: ok` |
| 4 | `hinh-5-4-ba-ket-qua.png` | Terminal | `curl.exe -i "http://localhost:8080/api/attachments/..%2f..%2f..%2f..%2fetc%2fpasswd/download"` | `HTTP/1.1 400 Bad Request` do Nginx (không phải 403 của WAF); dùng minh họa phân biệt "Nginx từ chối" với "ModSecurity chặn" |
| 5 | `hinh-5-11-detection-21-ca.png` | Terminal | `node docker/waf/tests/detection.mjs chup-5` (nhãn `chup-5` để KHÔNG ghi đè `waf-on-hardened-detection.json`; xóa `raw/chup-5-detection.json` sau khi chụp; có thể chụp 2 ảnh nếu dài) | Từng dòng: mã ca, HTTP, `modsecurity`/`nginx`/`lot`, `score=` và `rules=` (Rule ID); dòng `Tổng hợp` cuối cùng: `blockedByModSecurity: 19`, `rejectedByNginx400: 1`, `passed: 1` |
| 6 | `hinh-5-7-functional-26-ca.png` | Terminal | `node docker/waf/tests/functional.mjs chup-6` (xóa `raw/chup-6-functional.json` sau khi chụp) | 26 dòng `OK` (16 ca `L-*` và 10 ca `AG-*` của agent); dòng `Tổng hợp`: `falsePositives: 0`, `falsePositiveRate: 0.0%` |
| 7 | `hinh-5-6-audit-log-json-tho.png` | Terminal | `docker exec itdesk-waf-1 tail -n 1 /var/log/modsecurity/audit/audit.json` (trên Git Bash thêm `MSYS_NO_PATHCONV=1` ở đầu lệnh; chạy ngay sau một yêu cầu bị chặn, ví dụ ảnh số 3) | Một dòng JSON thật: `client_ip`, `uri`, `is_interrupted: true`, `http_code: 403`, `messages` có `ruleId` (không cần đọc hết, chụp phần đầu và phần `messages`) |
| 8 | `hinh-5-opt-audit-sample.png` | VS Code | Mở `docs/protect/raw/waf-audit-sample.json` | Một vài sự kiện đã rút gọn: `client_ip`, `uri`, `action: deny`, `anomaly_score`, danh sách `rules[].id` |
| 9 | `hinh-5-8-giao-dien-qua-waf.png` | Trình duyệt | Mở `http://localhost:8080`, đăng nhập `agent1@itdesk.local` (mật khẩu ở README mục 4), vào danh sách ticket | Giao diện hoạt động bình thường qua WAF; thanh địa chỉ `localhost:8080` |
| 10 | `hinh-5-9-giao-dien-bi-chan.png` | Trình duyệt + DevTools (F12 → Network) | Ở ô tìm kiếm ticket nhập `' OR 1=1--` rồi Enter | Giao diện hiện **bảng trống** (không có thông báo lỗi). Nếu không mở được DevTools (F12), thay bằng chạy `node docker/waf/tests/show-audit.mjs --uri "OR 1=1"` trong terminal và chụp kết quả (thấy `GET /api/tickets?q=…`, User-Agent trình duyệt, `DENY`, HTTP 403, Rule ID 942100). Nếu mở được DevTools: tab Network thấy yêu cầu `tickets?q=…` trạng thái **403** |
| 11 | `hinh-5-12-detectiononly.png` | Terminal | `$env:WAF_RULE_ENGINE='DetectionOnly'; docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d waf` rồi `curl.exe -i "http://localhost:8080/api/tickets?q=%27%20OR%201%3D1--"` (không có token nên sẽ trả 401 từ API, **không phải 403**) rồi `docker exec itdesk-waf-1 tail -n 1 /var/log/modsecurity/audit/audit.json` | Yêu cầu SQLi **không bị chặn** (mã 401 của API) nhưng dòng audit log cuối có `ruleId` 942100 và `is_interrupted: false`. Xong nhớ đặt lại: `Remove-Item Env:WAF_RULE_ENGINE; docker compose … up -d waf` |
| 12 | `hinh-5-13-paranoia2-chan-nham.png` | Terminal | Đặt `$env:WAF_PARANOIA='2'`, `up -d waf`, chờ ≥ 70 giây, chạy `node docker/waf/tests/functional.mjs chup-pl2` (xóa `raw/chup-pl2-functional.json` sau khi chụp) | Các dòng `LỖI … CHẶN NHẦM rules=942200 / 941320,942131 / 942120`; `falsePositives: 3`. Xong đặt lại `Remove-Item Env:WAF_PARANOIA` và `up -d waf` |
| 13 | `hinh-5-14-latency.png` | Terminal | Chạy `node docker/waf/tests/latency.mjs waf-baseline-rN` trong cấu hình có WAF, và `…no-waf-baseline-rN` trong cấu hình không WAF (cùng `.env.baseline`) | JSON `health` và `tickets` với `meanMs`, `medianMs`, `p95Ms`. Cần 1 ảnh cho mỗi cấu hình (không WAF / có WAF) |
| 14 | `hinh-5-opt-compose-waf-yml.png` (tuỳ chọn) | VS Code | Mở `docker-compose.waf.yml` | Dịch vụ `waf`: image đã ghim digest, `ALLOWED_METHODS`, `MODSEC_RULE_ENGINE`, paranoia |

**Ghi chú:**

- Ảnh 5, 6, 12, 13 là kết quả của chính các script trong repo; nếu chạy lại, số liệu có thể lệch nhẹ so với bảng trong chương (nhất là độ trễ). Khi đó phải cập nhật bảng cho khớp ảnh hoặc dùng đúng các file `docs/protect/raw/*.json` đã lưu.
- Ảnh 10 cần dữ liệu thật của giao diện; nếu tên ô tìm kiếm khác, tìm ô lọc ticket trên trang danh sách.
- Không chụp tài khoản/mật khẩu ngoài dữ liệu giả của lab.
