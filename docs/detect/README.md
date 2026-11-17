# GĐ4 — Detect: giám sát log và cảnh báo Telegram

**NIST CSF 1.1:** DE.CM-1 (giám sát mạng), DE.CM-7 (giám sát hoạt động bất thường), DE.AE-2 (phân tích sự kiện), DE.AE-5 (ngưỡng cảnh báo sự cố), PR.PT-1 (ghi và lưu nhật ký). Chỉ áp dụng cho **lab của nhóm**.

Mã nguồn: [`docker/detect/`](../../docker/detect/). Kết quả đo ngày 17/11/2026: [`docs/detect/raw/`](raw/). Kịch bản demo: [`demo-detect.md`](demo-detect.md). Chương báo cáo: [`docs/report/06-detect.md`](../report/06-detect.md).

## 1. Kiến trúc

```
 container api  ──► /var/log/itdesk/app.log (JSON, mọi sự kiện audit; rate_limited theo IP chỉ có ở đây)  ─┐
 container waf  ──► /var/log/modsecurity/audit/audit.json (mỗi dòng một giao dịch ModSecurity)           ─┤
                                                                                                         ▼
        docker exec ... tail -c +<offset>   (đọc phần MỚI mỗi giây, không sửa gì)
                                                                                                         ▼
                         docker/detect/detect.mjs  ──► rules.mjs (R1–R7, cửa sổ trượt, thời gian im lặng)
                                                                                                         ▼
                   console  +  docs/detect/raw/*.jsonl (--out)  +  Telegram (telegram.mjs)
```

- Bảng `audit_logs` trong PostgreSQL ghi **cùng** các sự kiện của `app.log` (hàm `audit()` ghi cả hai nơi); bộ phát hiện đọc `app.log` nên không cần mật khẩu DB.
- Bộ phát hiện **chỉ đọc**; không có quyền ghi vào ứng dụng hay DB. Chạy trên máy host (cần Docker CLI và Node 18+).
- Không có phụ thuộc npm.

## 2. Bật audit log (PR.PT-1)

| Nguồn | Đã bật từ | Kiểm tra |
|---|---|---|
| Audit log ứng dụng (`audit_logs` + `app.log`) | GĐ1 | `docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "select action, count(*) from audit_logs group by action order by 2 desc"` |
| Audit log ModSecurity (JSON) | GĐ3a (`docker-compose.waf.yml`: `MODSEC_AUDIT_ENGINE: RelevantOnly`, `MODSEC_AUDIT_LOG_FORMAT: JSON`) | `MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 tail -n 1 /var/log/modsecurity/audit/audit.json` |

## 3. Cấu hình Telegram (bạn tự làm, một lần)

Token và chat id là **bí mật của bạn**: chỉ đặt trong tệp `docker/detect/.env.detect` (đã bị `.gitignore`), không dán vào chat, tài liệu, ảnh chụp hay Git.

1. Trên Telegram, mở **@BotFather** → gửi `/newbot` → đặt tên và username → nhận **token** (dạng `123456:ABC...`).
2. Mở chat với bot vừa tạo trên điện thoại và gửi một tin bất kỳ (ví dụ `hi`).
3. Lấy **chat id**: mở trình duyệt vào `https://api.telegram.org/bot<TOKEN>/getUpdates` (thay `<TOKEN>`), tìm `"chat":{"id": <số>}`. Số đó là chat id. (Không chia sẻ trang này cho ai.)
4. Tạo tệp cấu hình:
   ```bash
   cd "/d/An Ninh Mang/itdesk"
   cp docker/detect/.env.detect.example docker/detect/.env.detect
   # mở docker/detect/.env.detect và điền TELEGRAM_BOT_TOKEN=... và TELEGRAM_CHAT_ID=...
   ```
5. Kiểm tra kết nối (gửi đúng một tin kiểm tra):
   ```bash
   node docker/detect/detect.mjs --test-telegram
   ```
   Điện thoại nhận tin "ITDesk Detect: tin kiểm tra kết nối (lab)". Không nhận được: kiểm tra đã nhắn tin cho bot ở bước 2, token/chat id không có khoảng trắng thừa, máy có Internet.

Chưa cấu hình thì bộ phát hiện **chỉ in ra console** và không gửi gì ra ngoài.

## 4. Chạy

```bash
cd "/d/An Ninh Mang/itdesk"
# hệ thống phải đang chạy, ví dụ hardened + WAF:
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d

node docker/detect/detect.mjs                                  # theo dõi liên tục (chỉ sự kiện mới từ lúc khởi động)
node docker/detect/detect.mjs --dry-run                        # không gửi Telegram dù đã cấu hình
node docker/detect/detect.mjs --out docs/detect/raw/alerts-<nhãn>.jsonl   # ghi thêm cảnh báo dạng JSON (kèm độ trễ)
node docker/detect/detect.mjs --replay-app <app.log> --replay-waf <audit.json>   # phân tích lại tệp có sẵn (không cần Docker)
```

Dừng bằng `Ctrl+C` (in tổng kết). Không có WAF (cấu hình không WAF): nguồn `waf` báo không đọc được, các quy tắc từ log ứng dụng (R2–R7) vẫn chạy.

Tạo sự kiện thử trong lab (cửa sổ khác): [`trigger-events.mjs`](../../docker/detect/trigger-events.mjs) — chỉ nhận địa chỉ cục bộ:

```bash
node docker/detect/trigger-events.mjs r2        # r1 | r2 | r4 | r5 | r6 | r7 | all
```

## 5. Quy tắc cảnh báo R1–R7

Ngưỡng mặc định, đổi bằng biến `DETECT_*` (xem `.env.detect.example`). "Im lặng" = sau một cảnh báo ngưỡng, cùng khóa không báo lại trong số giây này (mặc định 120).

| Mã | Điều kiện | Nguồn | Mức | Im lặng | NIST |
|---|---|---|---|---|---|
| **R1** WAF chặn nhiều | ≥ 5 yêu cầu `is_interrupted` từ cùng IP trong 60 giây (liệt kê Rule ID đã khớp, bỏ luật tổng hợp 949/959/980) | audit WAF | CAO | 120 s/IP | DE.CM-1, DE.AE-2 |
| **R2** Dò mật khẩu | ≥ 5 `login_failed` từ cùng IP trong 300 giây. **Không đếm** `reason=bad_current_password` | app | CAO | 120 s/IP | DE.CM-1, DE.AE-2 |
| **R3** Tài khoản bị khóa | Mỗi `account_locked`; ghi **nguồn** (đăng nhập sai hay đổi mật khẩu sai) theo `login_failed` ngay trước của cùng tài khoản | app | CAO | 30 s/tài khoản | DE.AE-2, DE.AE-5 |
| **R4** Nhiều lần 403 | ≥ 5 `forbidden_access` của cùng người dùng trong 300 giây | app | TRUNG BÌNH | 120 s | DE.CM-7 |
| **R5** Đổi vai trò | Mỗi `role_changed`; đổi lên `admin` là NGHIÊM TRỌNG | app | CAO / NGHIÊM TRỌNG | không | DE.CM-7, DE.AE-5 |
| **R6** Lạm dụng mật khẩu / giới hạn tần suất | (a) ≥ 3 `login_failed` có `reason=bad_current_password` trong 300 s ("đổi mật khẩu sai nhiều lần"); (b) ≥ 3 `rate_limited` theo IP (có `path`, chỉ ở log JSON) trong 60 s; (c) mỗi `rate_limited` có `scope=forgot_password_email` (có ở `audit_logs`) | app | TRUNG BÌNH | 120 s | DE.AE-2 |
| **R7** Tải tệp bị từ chối | `upload_rejected` với `executable_content` hoặc `content_mismatch` → CAO ngay; `type_or_extension` lặp ≥ 3 lần/300 s → TRUNG BÌNH; `too_large` chỉ ghi log | app | CAO / TRUNG BÌNH | 30 s | DE.CM-7, DE.AE-2 |

Sự kiện **chỉ ghi nhận, không cảnh báo:** `token_revoked`, `login_success`, `confidential_ticket_viewed`, `password_changed` (có trong log để điều tra; Bạn B/GĐ5 dùng làm mốc thời gian trong biên bản). Quy tắc dùng đúng tên sự kiện của GĐ3b (không đổi tên sự kiện cũ); xem `docs/handoff-cho-ban-B.md` mục 3.

Nội dung một cảnh báo Telegram (văn bản thường, không chứa token, header hay mật khẩu):

```
🔴 [CAO] R2 - Dò mật khẩu đăng nhập
5 lần đăng nhập sai trong 300 giây, lý do gần nhất: bad_password.
IP: 172.18.0.1
Thời điểm sự kiện: 17:36:35 17/11/2026 (giờ VN)
NIST CSF 1.1: DE.CM-1, DE.AE-2
Hệ thống: ITDesk (lab)
```

## 6. Kiểm thử và kết quả (17/11/2026)

| Kiểm tra | Cách chạy | Kết quả |
|---|---|---|
| Đơn vị: 14 kiểm thử quy tắc + Telegram | `node --test docker/detect/tests/rules.test.mjs` | **14/14 đạt** (gồm: không đếm `bad_current_password` ở R2; nguồn của R3; hai dạng `rate_limited`; thời gian im lặng; cảnh báo từ log WAF không chứa `Authorization`/`Bearer`; Telegram với máy chủ giả cục bộ) |
| Đầu-cuối, thực tế (hardened + WAF): chạy `trigger-events.mjs all` với `detect.mjs` chạy song song | `docs/detect/raw/trigger-e2e.txt`, `detect-e2e-console.txt`, `alerts-e2e.jsonl` | **7/7 quy tắc kích hoạt** (9 cảnh báo: R1, R4, R5×2, R7, R6×2, R2, R3); độ trễ từ lúc sự kiện được ghi đến lúc cảnh báo: **nhỏ nhất 91 ms, trung vị 440 ms, lớn nhất 1.809 ms** (R1 cao nhất vì audit WAF chỉ có độ phân giải giây) |
| Đầu-cuối có gửi Telegram (**máy chủ Telegram giả** cục bộ) | `alerts-demo.jsonl`, `trigger-demo.txt`, `detect-demo-console.txt` | **6/6 cảnh báo được gửi** đúng URL `/bot<token>/sendMessage`, đúng `chat_id`, đúng nội dung; độ trễ 510–2.728 ms |
| Gửi tới Telegram **thật** (điện thoại) | `node docker/detect/detect.mjs --test-telegram` | **Đạt (17/11, người dùng xác nhận):** tin kiểm tra kết nối đã đến điện thoại. Cảnh báo R1–R7 thật: xem dòng kế |
| Demo có gửi Telegram **thật** (R7, R5 ×2, R2, R3), `docs/detect/raw/alerts-quay-demo.jsonl` | **5/5 cảnh báo được gửi, 0 lỗi** (Telegram nhận đủ, 17/11 18:36 giờ VN); độ trễ 687–2.084 ms, trung vị 997 ms |

## 7. Lưu ý bảo mật và hạn chế

- **Audit log WAF chứa header `Authorization` (JWT) của từng yêu cầu** (phần `B` của log, xem `MODSEC_AUDIT_LOG_PARTS: ABIJDEFHZ`). Ai đọc được `audit.json` có thể dùng token còn hạn (30 phút ở hardened; đổi/đặt lại mật khẩu thu hồi token). Bộ phát hiện không sao chép header nào vào cảnh báo (có kiểm thử). **Chưa làm:** che trường `Authorization` khi ghi log WAF; hạn chế quyền đọc volume `itdesk_waf_logs`. Đây là việc nên làm ở GĐ5 hoặc ghi vào rủi ro còn lại.
- IP trong log khi thử từ chính máy host là IP cổng Docker (`172.18.0.1`): R1/R2 gộp mọi yêu cầu từ máy host vào một IP. Khi triển khai thật cần IP client thật (`TRUST_PROXY` đã đặt cho WAF).
- Bộ phát hiện giữ trạng thái **trong bộ nhớ**: khởi động lại thì mất bộ đếm; chỉ xử lý sự kiện **mới** từ lúc khởi động (muốn xử lý lại lịch sử dùng `--replay-*`).
- Đọc log bằng `docker exec` mỗi giây: đủ cho lab; không dành cho tải lớn. Nếu log bị xoay vòng/cắt, cần khởi động lại.
- Thông báo lỗi gửi Telegram không làm sập bộ phát hiện; cảnh báo vẫn có ở console và tệp `--out`.
- R4 đếm theo người dùng (không theo IP). R1/R2 đếm theo IP: tấn công từ nhiều IP, mỗi IP ít yêu cầu, sẽ không đạt ngưỡng.

## 8. Tệp

| Tệp | Nội dung |
|---|---|
| `docker/detect/rules.mjs` | Chuẩn hóa log, bộ quy tắc R1–R7, định dạng thông báo |
| `docker/detect/detect.mjs` | Chương trình theo dõi (CLI) |
| `docker/detect/telegram.mjs` | Gửi Telegram (đọc token từ môi trường) |
| `docker/detect/trigger-events.mjs` | Tạo sự kiện thử trong lab |
| `docker/detect/tests/rules.test.mjs` | 14 kiểm thử đơn vị |
| `docker/detect/.env.detect.example` | Mẫu cấu hình (không có bí mật) |
