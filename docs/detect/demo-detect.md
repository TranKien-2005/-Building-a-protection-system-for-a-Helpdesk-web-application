# Kịch bản demo GĐ4 — Detect: cảnh báo Telegram (khoảng 1 phút 15 giây)

Dành cho đoạn "Detect: cảnh báo Telegram" của video (CLAUDE.md, Giai đoạn 8, mục 5). Chạy trên **Git Bash (Windows)**, thư mục gốc repo, **chỉ với lab của dự án** (dữ liệu giả). Dùng cấu hình **hardened + WAF**.

Các lệnh đã chạy thử nguyên văn ngày 17/11/2026 (kết quả mong đợi là kết quả thật; UUID, giờ và độ trễ sẽ khác).

**Thuật ngữ (nói 1 câu khi cần):**
- **Audit log / nhật ký kiểm toán**: bản ghi các sự kiện bảo mật (đăng nhập sai, đổi vai trò…).
- **Ngưỡng cảnh báo**: số sự kiện trong một khoảng thời gian thì mới báo (ví dụ 5 lần đăng nhập sai trong 5 phút).
- **Bot Telegram**: tài khoản tự động nhận tin từ chương trình và gửi tới điện thoại.

## 0. Chuẩn bị trước khi quay (không đưa vào video)

1. **Cấu hình Telegram một lần** (xem `docs/detect/README.md` mục 3) và kiểm tra:
   ```bash
   cd "/d/An Ninh Mang/itdesk"
   node docker/detect/detect.mjs --test-telegram
   ```
   Điện thoại phải nhận "ITDesk Detect: tin kiểm tra kết nối (lab)". **Chưa nhận được thì chưa quay.**
2. Khởi động hệ thống và chờ khỏe:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
   until curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/health | grep -q 200; do sleep 2; done
   ```
3. Mở **2 cửa sổ Git Bash cạnh nhau** (A: bộ phát hiện, B: tạo sự kiện), cùng ở thư mục gốc repo, chữ lớn. Mở Telegram trên điện thoại (hoặc **Telegram Desktop/Web** trên máy để chụp màn hình dễ hơn) và để màn hình sáng.
4. **Chờ hơn 60 giây** sau lần chạy cuối có đăng nhập (hardened giới hạn 10 lần/phút).
5. Che/không mở `docker/detect/.env.detect` khi quay (có token). Không chụp màn hình có token.

---

## Bước 1 — Khởi động bộ phát hiện (khoảng 10 giây) — cửa sổ A

```bash
node docker/detect/detect.mjs --out docs/detect/raw/alerts-quay-demo.jsonl
```
**Mong đợi:**
```
ITDesk Detect bắt đầu. Telegram: BẬT | R1 5/60s, R2 5/300s, R4 5/300s, R6 3/300s
  nguồn app: itdesk-api-1:/var/log/itdesk/app.log từ byte <số>
  nguồn waf: itdesk-waf-1:/var/log/modsecurity/audit/audit.json từ byte <số>
```
(Phải thấy **Telegram: BẬT**; nếu TẮT là chưa có `.env.detect`.) Để cửa sổ này chạy.

| | |
|---|---|
| **Thuyết minh** | "Đây là bộ giám sát. Nó đọc hai nguồn nhật ký: nhật ký ứng dụng và nhật ký của tường lửa WAF, áp dụng bảy quy tắc, và gửi cảnh báo về điện thoại qua bot Telegram." |

## Bước 2 — Tạo hành vi đáng ngờ (khoảng 40 giây) — cửa sổ B

```bash
for s in r7 r5 r2; do node docker/detect/trigger-events.mjs $s; done
```
Ba kịch bản liên tiếp: tải lên tệp chứa thẻ mã PHP (R7), đổi vai trò người dùng (R5), dò mật khẩu một tài khoản đến khi bị khóa (R2, R3). Nếu muốn thêm tấn công bị WAF chặn: `node docker/detect/trigger-events.mjs r1` (R1).

**Mong đợi ở cửa sổ B (rút gọn):**
```
=== Kịch bản R7 ===  … R7 tải lên tệp chứa thẻ PHP: HTTP 415
=== Kịch bản R5 ===  … đổi employee2 -> agent: HTTP 200 … đổi lại -> employee: HTTP 200
=== Kịch bản R2 ===  … đăng nhập sai lần 1..5: HTTP 401, lần 6: HTTP 423 … Mở khóa employee4: HTTP 200
```
**Mong đợi ở cửa sổ A ngay khi các sự kiện xảy ra (trễ dưới 3 giây):**
```
[CAO] R7 Tải lên tệp bị từ chối | … chứa mã thực thi …
[CAO] R5 Đổi vai trò người dùng | … đổi từ employee sang agent … (2 dòng R5)
[CAO] R2 Dò mật khẩu đăng nhập | … 5 lần đăng nhập sai trong 300 giây …
[CAO] R3 Tài khoản bị khóa | … Nguồn: ĐĂNG NHẬP sai nhiều lần.
```

| | |
|---|---|
| **📸 CHỤP ẢNH 3** | `docs/report/images/hinh-6-5-detect-hai-cua-so.png` — hai cửa sổ cạnh nhau: B (kết quả tạo sự kiện) và A (các dòng cảnh báo R7, R5, R2, R3). |
| **Thuyết minh** | "Bây giờ em giả lập ba hành vi đáng ngờ: tải lên tệp chứa mã PHP, đổi vai trò một người dùng, và dò mật khẩu một tài khoản. Ở cửa sổ bên trái, mỗi hành vi đều được nhận diện trong vòng chưa đầy ba giây, kèm mức độ nghiêm trọng." |

## Bước 3 — Điện thoại nhận cảnh báo (khoảng 20 giây)

Quay/chụp màn hình Telegram: các tin cảnh báo vừa đến (R7, R5, R2, R3).

| | |
|---|---|
| **📸 CHỤP ẢNH 4** | `docs/report/images/hinh-6-3-telegram-r2-r3.png` — tin cảnh báo **R2** và **R3** (thấy chữ `[CAO]`, tên quy tắc, IP, giờ VN, mục NIST). |
| **📸 CHỤP ẢNH 5** | `docs/report/images/hinh-6-2-telegram-r7-r5.png` — các tin **R7** và **R5** (và R1 nếu có chạy). |
| **Thuyết minh** | "Cùng lúc đó điện thoại nhận được các cảnh báo này. Mỗi tin cho biết quy tắc nào bị kích hoạt, mức độ, địa chỉ IP, thời điểm và mục tương ứng của khung NIST. Người trực hệ thống biết ngay để xử lý." |
| **NIST** | DE.CM-1, DE.CM-7, DE.AE-2, DE.AE-5 |

> **Khi chụp Telegram trên máy tính:** chỉ lấy **khung chat bên phải** (từ tên bot "ITDesk Detect Lab" trở xuống). **Không** chụp danh sách chat bên trái: có chat "Telegram - Login code", chat BotFather (nhắc tới token) và chat cá nhân. Cách cắt: xem phần "Hướng dẫn chụp" cuối tệp.

> Điện thoại **không nhận** sau ~10 giây? Xem cửa sổ A: nếu có dòng `! gửi Telegram thất bại` thì kiểm tra Internet/token; nếu không thấy cảnh báo ở A thì xem bảng "Sự cố thường gặp" cuối tệp.

## Bước 4 — Dừng và tổng kết (khoảng 5 giây)

Ở cửa sổ A bấm `Ctrl+C`: in tổng kết (`Sự kiện đã xử lý`, `cảnh báo`, `gửi Telegram`).

| | |
|---|---|
| **Thuyết minh** | "Mọi sự kiện đều có sẵn trong nhật ký kiểm toán của hệ thống, nên bộ giám sát chỉ cần đọc thêm và đặt ngưỡng. Bước tiếp theo là phản ứng: tự động chặn IP." (Chuyển sang đoạn Respond.) |

---

## Ảnh khác cho báo cáo (không bắt buộc trong video)

Chạy **một lần**, chụp riêng (ở thư mục gốc repo):

**Ảnh 1 — `docs/report/images/hinh-6-1-audit-logs-ung-dung.png`** (audit log ứng dụng đã bật):
```bash
docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "select action, count(*) from audit_logs group by action order by 2 desc"
```
Phải thấy danh sách sự kiện kiểm toán và số lượng: `login_failed`, `forbidden_access`, `role_changed`, `upload_rejected`, `account_locked`…

**Ảnh 2 — `docs/report/images/hinh-6-4-kiem-thu-14-14.png`** (kiểm thử đơn vị):
```bash
node --test docker/detect/tests/rules.test.mjs 2>&1 | grep -E "^(✔|✖|ℹ (tests|pass|fail))"
```
Phải thấy 14 dòng `✔`, `ℹ tests 14`, `ℹ pass 14`, `ℹ fail 0`.

**Ảnh 6 — `docs/report/images/hinh-6-6-do-tre.png`** (độ trễ cảnh báo; chạy sau khi đã làm Bước 1–2 với `--out` đó):
```bash
node -e "const a=require('fs').readFileSync('docs/detect/raw/alerts-quay-demo.jsonl','utf8').trim().split('\n').map(JSON.parse);console.table(a.map(x=>({quytac:x.rule,mucdo:x.severity,tre_ms:x.latencyMs})))"
```
Phải thấy bảng quy tắc, mức độ và độ trễ (ms) của từng cảnh báo (thường dưới 3.000 ms).

Audit log của **WAF** đã có ở Hình 5.5–5.6 (chương 5.1); không cần chụp lại.

## Hướng dẫn chụp 6 ảnh (làm từng bước)

### Cách chụp và lưu ảnh trên Windows (dùng cho cả 6 ảnh)
1. Bấm **`Win + Shift + S`**: màn hình mờ đi và hiện thanh công cụ ở trên cùng. Chọn biểu tượng **hình chữ nhật** (Rectangular Snip).
2. **Kéo chuột** để chọn đúng vùng cần chụp (xem cột "Vùng chụp" ở bảng dưới). Thả chuột: ảnh được chép vào bộ nhớ tạm.
3. Bấm thông báo nhỏ ở góc dưới phải ("Snip saved to clipboard") để mở **Snipping Tool**, rồi bấm **`Ctrl + S`**.
4. Chọn thư mục **`D:\An Ninh Mang\itdesk\docs\report\images`**, gõ **đúng tên tệp** (cột "Tên tệp"), định dạng **PNG**, bấm Save.
5. Nếu ảnh chụp thừa vùng: mở ảnh bằng Snipping Tool và dùng công cụ **Crop** (cắt) rồi lưu đè cùng tên.

### Bảng 6 ảnh

| ☐ | Ảnh | Tên tệp (lưu đúng tên) | Vùng chụp | Phải thấy | Lệnh/ghi chú |
|---|---|---|---|---|---|
| ☑ đã có | 3 | `hinh-6-5-detect-hai-cua-so.png` | **Hai cửa sổ Git Bash** cạnh nhau, không cần bàn phím hay thanh tác vụ | Cửa sổ A: các dòng `[CAO] R7`, `R5` (2 dòng), `R2`, `R3` và dòng tổng kết `Sự kiện đã xử lý: 13, cảnh báo: 5, gửi Telegram: 5, lỗi gửi: 0`. Cửa sổ B: các kịch bản R7, R5, R2 đã chạy xong | Ảnh bạn đã chụp **đạt**, chỉ cần lưu lại đúng tên |
| ☑ đã có | 4 | `hinh-6-3-telegram-r2-r3.png` | **Chỉ khung chat bên phải** của Telegram (từ tên "ITDesk Detect Lab" xuống hết tin nhắn). **Cắt bỏ** danh sách chat bên trái | Tin **R2** (Dò mật khẩu đăng nhập) và **R3** (Tài khoản bị khóa): mức `[CAO]`, IP, giờ VN, mục NIST | Ảnh bạn đã chụp **đạt về nội dung**, nhưng phải **cắt khung trái** (có Login code, BotFather) trước khi lưu |
| ☑ đã có | 5 | `hinh-6-2-telegram-r7-r5.png` | Như ảnh 4: chỉ khung chat bên phải | Tin **R7** (Tải lên tệp bị từ chối) và **R5** (Đổi vai trò, 2 tin) | Cuộn chat lên đầu để thấy R7, R5, R5; cắt khung trái; **không** chụp tin kiểm tra kết nối nếu muốn gọn |
| ☑ đã có | 1 | `hinh-6-1-audit-logs-ung-dung.png` | **Cửa sổ Git Bash** chứa lệnh và kết quả | Bảng `action \| count`: `login_failed`, `login_success`, `forbidden_access`, `role_changed`, `upload_rejected`, `account_locked`… | Lệnh ở mục "Ảnh 1" phía trên. Chạy `clear` trước khi chạy lệnh cho màn hình sạch |
| ☑ đã có | 2 | `hinh-6-4-kiem-thu-14-14.png` | **Cửa sổ Git Bash** | 14 dòng `✔`, rồi `ℹ tests 14`, `ℹ pass 14`, `ℹ fail 0` | Lệnh ở mục "Ảnh 2" phía trên |
| ☑ đã có | 6 | `hinh-6-6-do-tre.png` | **Cửa sổ Git Bash** | Bảng 5 dòng: `R7`, `R5`, `R5`, `R2`, `R3` với cột `tre_ms` (độ trễ, thường dưới 3.000 ms) | Lệnh ở mục "Ảnh 6" phía trên; đọc từ tệp `docs/detect/raw/alerts-quay-demo.jsonl` bạn **đã có** (không cần chạy lại demo) |

### Làm 3 ảnh còn lại (1, 2, 6) trong 2 phút
Mở **một** cửa sổ Git Bash ở thư mục gốc, rồi lần lượt (mỗi lệnh: chạy, chụp, `clear`):

```bash
cd "/d/An Ninh Mang/itdesk"
clear
```
1. Chạy lệnh **Ảnh 1** (mục "Ảnh khác" phía trên) → chụp → `clear`.
2. Chạy lệnh **Ảnh 2** → chụp → `clear`.
3. Chạy lệnh **Ảnh 6** → chụp.

Lệnh Ảnh 1 và 2 không đăng nhập nên không dính giới hạn tần suất; chạy lúc nào cũng được.

### Kiểm tra cuối (1 lệnh)
Sau khi lưu đủ, chạy lệnh này để xem đủ 6 tệp chưa:
```bash
ls docs/report/images | grep "hinh-6-"
```
Phải thấy đúng 6 tệp (số hình theo thứ tự trong chương 6): `hinh-6-1-audit-logs-ung-dung`, `hinh-6-2-telegram-r7-r5`, `hinh-6-3-telegram-r2-r3`, `hinh-6-4-kiem-thu-14-14`, `hinh-6-5-detect-hai-cua-so`, `hinh-6-6-do-tre`. Khi đủ, nhắn tôi để tôi chèn vào chương 6.

### Điều cần nhớ
- **Không dùng ảnh dựng**: ảnh phải là kết quả thật như bảng trên.
- **Không chụp** tệp `docker/detect/.env.detect`, trang `getUpdates`, tin của BotFather có token, hay danh sách chat cá nhân.
- Ảnh Telegram trên điện thoại cũng được (chụp màn hình điện thoại rồi chuyển về máy); khi đó vẫn nhớ che tên và số điện thoại.

## Sự cố thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| Bước 1 báo `Telegram: TẮT` | Chưa có `docker/detect/.env.detect` hoặc thiếu `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`. |
| Bước 1: `không đọc được` một nguồn | Container chưa chạy (`docker ps`). Không WAF thì nguồn `waf` luôn báo vậy, các quy tắc còn lại vẫn chạy. |
| Chạy `trigger-events.mjs` báo `429` | Đang trong cửa sổ giới hạn 10 lần/phút. Chờ hơn 60 giây. |
| R2 không báo dù đã sai 6 lần | Cửa sổ A bật **sau** khi tạo sự kiện (chỉ đọc sự kiện mới). Bật A trước, rồi chạy B. |
| Cảnh báo R1 không đến | Phải có WAF (`docker-compose.waf.yml`); và cần ≥ 5 yêu cầu bị chặn trong 60 giây. |
| Lỗi `Cannot find module` | Đang đứng sai thư mục: `cd "/d/An Ninh Mang/itdesk"`. |
| Quay lại demo từ đầu | Chờ 65 giây giữa hai lần; hoặc đổi tài khoản thử trong `trigger-events.mjs`. Script tự mở khóa `employee4` sau R2. |
