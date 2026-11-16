# GĐ3a — WAF (Nginx + ModSecurity + OWASP CRS): hướng dẫn dùng

Chương báo cáo: [`docs/report/05-protect-waf.md`](../report/05-protect-waf.md). Ảnh cần chụp thật: [`screenshots-can-chup.md`](screenshots-can-chup.md).

## 1. Vận hành

| Việc | Lệnh |
|---|---|
| Bật WAF (hardened) | `docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d` |
| Bật WAF (baseline) | như trên, đổi `.env.hardened` → `.env.baseline` |
| Tắt WAF (về như cũ) | `docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.baseline down`, rồi `up -d --remove-orphans` **chỉ với** `-f docker-compose.yml` |
| Chỉ ghi log, không chặn | `WAF_RULE_ENGINE=DetectionOnly docker compose … up -d waf` (PowerShell: `$env:WAF_RULE_ENGINE='DetectionOnly'`) |
| Đổi paranoia | `WAF_PARANOIA=2 docker compose … up -d waf` (mặc định 1; mức 2 chặn nhầm luồng tạo ticket/bình luận, xem chương 5.1.4) |
| Đổi cổng WAF | `WEB_PORT=8081` |
| Luật loại trừ riêng | `docker/waf/rules/` (dải ID 1000000–1001999) |

Lưu ý: ở hardened, `/auth/*` giới hạn 10 yêu cầu/phút; chạy script kiểm thử liên tiếp cần chờ hơn 1 phút giữa các lần.

## 2. Kiểm thử (`docker/waf/tests/`)

| Script | Lệnh | Kết quả |
|---|---|---|
| Phát hiện/chặn + Rule ID + anomaly score | `node docker/waf/tests/detection.mjs <nhãn>` (thêm `WAF_AUDIT=0` nếu chạy không có WAF) | `docs/protect/raw/<nhãn>-detection.json` |
| Luồng hợp lệ (employee/admin/agent) | `node docker/waf/tests/functional.mjs <nhãn>` | `docs/protect/raw/<nhãn>-functional.json` |
| Độ trễ 50 yêu cầu | `node docker/waf/tests/latency.mjs <nhãn>` | `docs/protect/raw/<nhãn>-latency.json` |
| Trích mẫu audit log rút gọn | `node docker/waf/tests/extract-audit-sample.mjs` | `docs/protect/raw/waf-audit-sample.json` |
| Chạy MỘT ca, in gọn 1 dòng (demo) | `node docker/waf/tests/detection.mjs <nhãn> --only A-SQLI2` (nhiều ca: `--only A-SQLI2,A-XSS1`) | 1 dòng/ca; lưu X-Test-Id ca cuối vào `docs/protect/raw/last-test-id.json`; không chạy dò mật khẩu, không ghi đè file kết quả đầy đủ |
| In log dễ đọc của ca vừa chạy | `node docker/waf/tests/show-audit.mjs --last` (hoặc `--id <X-Test-Id>`; hoặc `--uri "OR 1=1"` để tìm yêu cầu mới nhất có URI chứa đoạn đó, ví dụ yêu cầu gửi từ trình duyệt) | Thời gian, IP, URI, hành động, anomaly score, Rule ID |

Kịch bản quay video/chụp ảnh khoảng 2 phút (từng bước, lệnh copy-paste, thuyết minh): [`demo-waf.md`](demo-waf.md).

Chỉ chạy với lab của dự án. Mỗi yêu cầu có header `X-Test-Id` để đối chiếu với audit log.

## 3. Audit log ModSecurity — dành cho GĐ4 (Detect) và GĐ5 (Fail2ban)

**Vị trí:** trong container `itdesk-waf-1`: `/var/log/modsecurity/audit/audit.json`; volume Docker `itdesk_waf_logs` (đường dẫn trong volume: `audit/audit.json`). Đọc nhanh:

```
# Git Bash: thêm MSYS_NO_PATHCONV=1 ở đầu mỗi lệnh docker exec dưới đây (nếu không, đường dẫn /var/log bị đổi sai)
MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 tail -n 5 /var/log/modsecurity/audit/audit.json
MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 cat /var/log/modsecurity/audit/audit.json > waf-audit.jsonl   # chép ra máy host
```

**Định dạng:** mỗi dòng là **một** đối tượng JSON `{"transaction": {...}}` (JSON Lines). Cấu hình: `SecAuditLogFormat JSON`, `SecAuditLogType Serial`, `SecAuditEngine RelevantOnly`.

**Chỉ những giao dịch "đáng chú ý" mới được ghi:** có luật khớp, hoặc phản hồi có mã 4xx (trừ 404) / 5xx (`SecAuditLogRelevantStatus ^(?:5|4(?!04))`). Yêu cầu bình thường mã 200/201 không có luật khớp thì **không** có dòng log. Hệ quả: đăng nhập sai (401), bị cấm (403), bị giới hạn tần suất (429) đều có dòng, kể cả khi không có luật CRS nào khớp (`messages` rỗng/không có).

**Các trường quan trọng** (đường dẫn trong dòng JSON **gốc**). [`raw/waf-audit-sample.json`](raw/waf-audit-sample.json) là bản **rút gọn** của 8 sự kiện thật: bỏ body/headers/response và làm phẳng tên trường (`client_ip`, `uri`, `http_code`, `is_interrupted`, `action`, `anomaly_score`, `rules[]`, `decision_rule`):

| Thông tin | Trường | Ví dụ / ghi chú |
|---|---|---|
| Thời gian | `transaction.time_stamp` | `Mon Nov 16 03:21:47 2026` (múi giờ UTC của container, định dạng ctime, **không** phải ISO 8601) |
| IP client | `transaction.client_ip` | Trong lab chạy trên Docker Desktop (Windows) mọi yêu cầu từ máy host đều hiện `172.18.0.1` (cổng mạng Docker), **không** phải IP máy gọi; Fail2ban chặn IP này sẽ chặn cả máy host. IP thật chỉ khác khi gọi từ máy khác trong LAN |
| Phương thức, URI | `transaction.request.method`, `transaction.request.uri` | `GET`, `/api/tickets?q=...` (URI gồm cả query string) |
| User-Agent | `transaction.request.headers["User-Agent"]` | tên khóa có thể là `User-Agent` hoặc `user-agent` tùy client |
| Mã phản hồi | `transaction.response.http_code` | `403` khi bị chặn |
| Hành động | `transaction.is_interrupted` | `true` = ModSecurity đã chặn (deny/403); `false` = cho qua (kể cả khi luật có khớp ở chế độ `DetectionOnly`) |
| Rule ID | `transaction.messages[].details.ruleId` | chuỗi, ví dụ `"942100"`. Một giao dịch có nhiều phần tử (mỗi luật khớp một phần tử) |
| Thông điệp luật | `transaction.messages[].message` | ví dụ `SQL Injection Attack Detected via libinjection` |
| Mức nghiêm trọng | `transaction.messages[].details.severity` | `"2"` CRITICAL (5 điểm), `"3"` ERROR (4), `"4"` WARNING (3), `"5"` NOTICE (2) |
| Tệp luật | `transaction.messages[].details.file` | ví dụ `REQUEST-942-APPLICATION-ATTACK-SQLI.conf` |
| **Anomaly score tổng** | không có trường riêng: lấy từ phần tử `messages[]` có `details.ruleId == "949110"`, thông điệp dạng `Inbound Anomaly Score Exceeded (Total Score: 15)` | tách bằng regex `Total Score:\s*(\d+)`. Nếu không có 949110 (chưa vượt ngưỡng) thì cộng điểm theo `severity` của các luật phát hiện. Các luật `949*`, `959*`, `980*` là luật tổng hợp/ra quyết định, không tính là luật phát hiện |
| ID giao dịch | `transaction.unique_id` | dùng để đối chiếu |

Gợi ý cho GĐ4/GĐ5:

- **Detect (cảnh báo):** đếm theo `client_ip` các dòng có `is_interrupted == true` (nhiều lần bị chặn) hoặc `response.http_code` 401/403/429 trong một cửa sổ thời gian; gửi kèm danh sách `ruleId` và `anomaly score`.
- **Fail2ban:** mỗi sự kiện bị chặn nằm trên **một dòng** có cả `"client_ip":"…"` và `"is_interrupted":true`; regex dạng `^\{"transaction":\{"client_ip":"<HOST>".*"is_interrupted":true` (**chưa kiểm thử**, cần thử trong GĐ5). Thời gian cần đọc từ `time_stamp` (không phải ISO), hoặc dùng thời điểm đọc dòng. Nhớ lưu ý IP `172.18.0.1` ở trên (nên thêm `ignoreip` hoặc chạy demo từ máy khác).
- Audit log của **ứng dụng** (đăng nhập sai, khóa tài khoản…) nằm ở log JSON của `api`/bảng `audit_logs`, bổ sung cho log WAF; xem `docs/identify/manual-checks.md` mục 3.
