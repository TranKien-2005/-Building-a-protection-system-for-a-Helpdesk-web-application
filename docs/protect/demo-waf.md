# Kịch bản demo GĐ3a — WAF (khoảng 2 phút)

Dành cho người chưa quen. Chạy trên **Git Bash (Windows)**, tại thư mục gốc repo, **chỉ với hệ thống lab của dự án** (dữ liệu giả). Dùng cấu hình **baseline** để thấy rõ "trước/sau": cùng một yêu cầu tấn công, lúc không có WAF thì lọt tới ứng dụng, lúc có WAF thì bị chặn.

Các lệnh dưới đây đã được chạy thử nguyên văn trên máy lab ngày 16/11/2026; kết quả mong đợi là kết quả thật của lần chạy đó (mã X-Test-Id, thời gian và UUID ticket sẽ khác mỗi lần).

**Thuật ngữ dùng trong demo (nói 1 câu khi cần):**
- **WAF** (Web Application Firewall): tường lửa ứng dụng web, đứng trước ứng dụng, đọc từng yêu cầu HTTP và chặn yêu cầu có dấu hiệu tấn công.
- **403 Forbidden**: mã lỗi HTTP nghĩa là "bị cấm", WAF trả về khi chặn.
- **Rule ID**: số hiệu của luật (trong bộ luật OWASP CRS) đã phát hiện yêu cầu. Ví dụ 942100 = SQL injection.
- **Anomaly score** (điểm bất thường): mỗi luật khớp cộng điểm; tổng từ **5** trở lên thì WAF chặn.

## 0. Chuẩn bị trước khi quay (không đưa vào video)

1. Mở Docker Desktop, chờ trạng thái **Engine running**.
2. Mở Git Bash, chạy:
   ```bash
   cd "/d/An Ninh Mang/itdesk"
   clear
   ```
3. Phóng to cửa sổ terminal (≥ 150 cột) và tăng cỡ chữ để dễ đọc trong video. Ảnh chụp nên có cả thanh tiêu đề cửa sổ.
4. Mỗi lần chạy lại demo từ đầu, bắt đầu từ bước A (bước A tự gỡ WAF nếu đang bật).

---

## A. Hệ thống KHÔNG có WAF (khoảng 25 giây)

**Lệnh A1 — khởi động hệ thống không WAF và chờ sẵn sàng:**
```bash
docker compose -f docker-compose.yml --env-file backend/.env.baseline up -d --remove-orphans
until curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/health | grep -q 200; do sleep 2; done
docker compose -f docker-compose.yml --env-file backend/.env.baseline ps --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'
```
**Mong đợi:** bảng 3 dịch vụ `api`, `db`, `web` (không có `waf`); `web` công khai cổng `0.0.0.0:8080->8080/tcp`; `api`, `db` trạng thái `healthy` (`web` có thể còn `health: starting` vài giây, không sao).

**Lệnh A2 — gửi một yêu cầu tấn công mẫu (SQL injection kiểu UNION SELECT):**
```bash
WAF_AUDIT=0 node docker/waf/tests/detection.mjs demo-khong-waf --only A-SQLI2
```
**Mong đợi (1 dòng kết quả):**
```
[A-SQLI2] SQLi UNION SELECT trong q -> HTTP 200 | LỌT QUA tới ứng dụng | score=- | rules=- | X-Test-Id=<UUID>
Đã ghi …\docs\protect\raw\last-test-id.json
```
(Dòng thứ hai là thông báo của script, bình thường. `WAF_AUDIT=0` = báo cho script biết là chưa có WAF nên không đọc log WAF.)

| | |
|---|---|
| **Ảnh cần chụp** | `docs/report/images/hinh-5-d1-khong-waf-lot.png` — cả A1 (bảng 3 dịch vụ) và dòng kết quả A2, thấy rõ `HTTP 200` và `LỌT QUA` |
| **Thuyết minh** | "Đây là hệ thống Helpdesk chưa có lớp bảo vệ nào ở phía trước. Em gửi một yêu cầu có chứa mã SQL injection. Kết quả là HTTP 200: yêu cầu đi thẳng tới ứng dụng mà không bị ai chặn. Ở bước này không có lớp nào kiểm tra nội dung yêu cầu." |

> Lưu ý khi thuyết minh: "LỌT QUA" nghĩa là yêu cầu tới được ứng dụng, **không** có nghĩa tấn công đã thành công.

---

## B. Bật WAF (khoảng 20 giây)

**Lệnh B1:**
```bash
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.baseline up -d
until docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.baseline ps waf --format '{{.Status}}' | grep -q healthy; do sleep 2; done
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.baseline ps --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'
```
**Mong đợi:** thêm dịch vụ **`waf`** `healthy` giữ cổng `0.0.0.0:8080->8080/tcp`; `web` giờ chỉ còn `8080/tcp` (không còn công khai ra máy host). Chờ lệnh `until` khoảng 20–40 giây.

| | |
|---|---|
| **Ảnh cần chụp** | `docs/report/images/hinh-5-d2-bat-waf.png` — bảng 4 dịch vụ, nhìn thấy `waf` giữ cổng 8080, `web` chỉ `8080/tcp` |
| **Thuyết minh** | "Bây giờ em bật lớp WAF bằng một file cấu hình bổ sung, không sửa code ứng dụng. WAF giữ cổng 8080 mà người dùng vẫn truy cập; ứng dụng phía sau không còn mở ra ngoài. Mọi yêu cầu phải đi qua WAF." |

---

## C. Chạy lại đúng ca đó — bị chặn 403 (khoảng 25 giây)

**Lệnh C1 — cùng ca A-SQLI2:**
```bash
node docker/waf/tests/detection.mjs demo-co-waf --only A-SQLI2
```
**Mong đợi:**
```
[A-SQLI2] SQLi UNION SELECT trong q -> HTTP 403 | ModSecurity CHẶN (403) | score=15 | rules=942100,942190,942360 | X-Test-Id=<UUID>
```

**Lệnh C2 — (tuỳ chọn, thêm vài ca khác để thấy đủ 3 kiểu kết quả):**
```bash
node docker/waf/tests/detection.mjs demo-co-waf --only A-XSS1,A-SCAN1,A-LFI1,A-UPL2 | grep '^\['
```
**Mong đợi (4 dòng):**
```
[A-XSS1] XSS <script> trong q -> HTTP 403 | ModSecurity CHẶN (403) | score=20 | rules=941100,941110,941160,941390 | X-Test-Id=…
[A-SCAN1] User-Agent của công cụ quét SQLi -> HTTP 403 | ModSecurity CHẶN (403) | score=5 | rules=913100 | X-Test-Id=…
[A-LFI1] Path traversal ../ trong đường dẫn -> HTTP 400 | Nginx từ chối (400) | score=- | rules=- | X-Test-Id=…
[A-UPL2] Tải lên nội dung <?php trong tệp .txt -> HTTP 201 | LỌT QUA tới ứng dụng | score=- | rules=- | X-Test-Id=…
```

| | |
|---|---|
| **Ảnh cần chụp** | `docs/report/images/hinh-5-d3-waf-chan-403.png` — dòng C1 (HTTP 403, ModSecurity CHẶN, score=15, 3 Rule ID). Nếu chạy C2: `hinh-5-d3b-ba-ket-qua.png` (ModSecurity chặn / Nginx từ chối / lọt qua) |
| **Thuyết minh** | "Cùng yêu cầu đó, bây giờ nhận HTTP 403 — bị WAF chặn, không tới được ứng dụng. Có 3 luật cùng phát hiện (942100, 942190, 942360), tổng điểm 15, vượt ngưỡng 5 nên bị chặn." Nếu chạy C2: "WAF không phải tất cả: một ca do chính Nginx từ chối vì đường dẫn dị dạng (400), và một ca mã độc nằm trong nội dung tệp tải lên thì WAF chưa bắt được — phải kiểm tra ở code, ở giai đoạn vá." |

---

## D. Xem log của đúng ca vừa bị chặn (khoảng 30 giây)

Chạy lại một ca (để "ca vừa chạy" là ca bạn muốn show), rồi in log dễ đọc:
```bash
node docker/waf/tests/detection.mjs demo-co-waf --only A-SQLI2
node docker/waf/tests/show-audit.mjs --last
```
(`--last` = ca cuối cùng chạy bằng `--only`; script lấy mã X-Test-Id đã lưu và tìm đúng bản ghi trong audit log của ModSecurity. Muốn xem ca khác dùng `--id <X-Test-Id>` copy từ dòng kết quả.)

**Mong đợi:**
```
Thời gian (UTC) : Mon Nov 16 11:07:22 2026
IP client       : 172.18.0.1
Yêu cầu         : GET /api/tickets?q=' UNION SELECT NULL,NULL,NULL--
Hành động       : DENY  (HTTP 403, is_interrupted=true)
Anomaly score   : 15  (ngưỡng chặn: 5)
Luật khớp (3):
  942100  [CRITICAL]  SQL Injection Attack Detected via libinjection  (REQUEST-942-APPLICATION-ATTACK-SQLI.conf)
  942190  [CRITICAL]  Detects SQL code execution and information gathering attempts  (REQUEST-942-APPLICATION-ATTACK-SQLI.conf)
  942360  [CRITICAL]  Detects concatenated basic SQL injection and SQLLFI attempts  (REQUEST-942-APPLICATION-ATTACK-SQLI.conf)
X-Test-Id       : <UUID>
```
(Thời gian khác mỗi lần. `IP client` luôn là `172.18.0.1` trong lab chạy Docker Desktop: đó là cổng mạng Docker, không phải lỗi.)

**Muốn cho thấy log gốc (JSON thô) do WAF ghi, trích các trường chính** (lọc bằng `grep` để không in cả header như token đăng nhập):
```bash
MSYS_NO_PATHCONV=1 docker exec itdesk-waf-1 tail -n 1 /var/log/modsecurity/audit/audit.json | grep -oE '"(time_stamp|client_ip|uri|is_interrupted|http_code|ruleId)":("[^"]*"|[a-z0-9]+)'
```
(`MSYS_NO_PATHCONV=1` bắt buộc trên Git Bash: nếu thiếu, Git Bash tự đổi `/var/log/...` thành `C:/Program Files/Git/var/log/...` và báo `No such file or directory`. PowerShell/CMD không cần.)

Mong đợi: `client_ip`, `time_stamp`, `is_interrupted:true`, `uri`, `http_code:403` và các dòng `"ruleId":"942100"`, `942190`, `942360`, `949110` (chạy ngay sau khi chạy `--only A-SQLI2` thì dòng log cuối chính là ca đó). `949110` là luật tổng hợp điểm: nó quyết định chặn khi tổng điểm vượt ngưỡng.

| | |
|---|---|
| **Ảnh cần chụp** | `docs/report/images/hinh-5-d4-audit-log-de-doc.png` — kết quả `show-audit.mjs --last` (thấy IP, URI, hành động, anomaly score, Rule ID). Tuỳ chọn: `hinh-5-d4b-audit-log-json-tho.png` — dòng JSON gốc |
| **Thuyết minh** | "Mỗi lần chặn, WAF ghi một bản ghi audit log dạng JSON. Đây là cách em đọc lại: thời gian, địa chỉ nguồn, URI bị tấn công, hành động là DENY, điểm bất thường 15 và danh sách Rule ID đã khớp. Log này là đầu vào cho giai đoạn Detect gửi cảnh báo Telegram và giai đoạn Respond tự chặn IP bằng Fail2ban." |

---

## E. Người dùng hợp lệ vẫn dùng bình thường (khoảng 20 giây)

**Lệnh E1 — chạy 26 thao tác hợp lệ (employee, admin và agent) qua WAF:**
```bash
node docker/waf/tests/functional.mjs demo-co-waf
```
**Mong đợi:** 26 dòng bắt đầu bằng `OK` (gồm `L-LOGIN`, `L-SEARCH1` tìm tiếng Việt, `L-CREATE2` tạo ticket có ký tự đặc biệt, và 10 dòng `AG-*` của kỹ thuật viên: đăng nhập, nhận việc `AG-CLAIM`, đổi trạng thái, bình luận nội bộ `AG-NOTE`…), dòng cuối:
```
Tổng hợp: {"total":26,"passed":26,"falsePositives":0,"falsePositiveRate":"0.0%", …}
```

**Bước E2 — (tuỳ chọn, khoảng 30 giây) cho thấy bằng giao diện web** (không cần DevTools/F12):

1. Mở trình duyệt, vào `http://localhost:8080`, đăng nhập `agent1@itdesk.local` / `Lab#Itdesk2026` (mật khẩu lab). Vào mục **Tất cả ticket**: danh sách hiện bình thường → giao diện dùng được qua WAF. *(Chụp `hinh-5-d5b-giao-dien-qua-waf.png`.)*
2. Ở ô tìm kiếm trong trang đó gõ `' OR 1=1--` rồi Enter. Danh sách trở thành **bảng trống** (không có ticket nào): lý do là trình duyệt đã gửi yêu cầu tìm kiếm có chứa mã SQL injection, **WAF chặn bằng 403** nên không có dữ liệu trả về. Giao diện hiện tại không hiển thị thông báo lỗi 403, chỉ hiện bảng trống. *(Chụp `hinh-5-d5c-giao-dien-bi-chan.png`: thấy cả ô tìm kiếm có `' OR 1=1--` lẫn bảng trống, và thanh địa chỉ `…/tickets?q=%27%20OR%201%3D1--`.)*
3. Quay lại terminal, chứng minh bằng log WAF rằng **chính yêu cầu từ trình duyệt đó bị chặn**:
   ```bash
   node docker/waf/tests/show-audit.mjs --uri "OR 1=1"
   ```
   (`--uri` = tìm yêu cầu **mới nhất** có URI chứa đoạn chữ này.) **Mong đợi:** `Yêu cầu: GET /api/tickets?q=' OR 1=1--&sort=…`, `User-Agent` là trình duyệt của bạn (Mozilla/… Edg/…), `Hành động: DENY (HTTP 403 …)`, `Anomaly score` ≥ 5 và Rule ID `942100`. *(Chụp `hinh-5-d5d-log-yeu-cau-trinh-duyet.png`.)*

> **Không bấm được F12?** Không cần DevTools: bước 3 dùng log của WAF để chứng minh mã 403. Nếu vẫn muốn xem trong trình duyệt, thử `Ctrl+Shift+I`, hoặc menu `⋯` → *Công cụ khác* → *Công cụ dành cho nhà phát triển*; có thể F12 đang bị phần mềm quay màn hình chiếm phím tắt.

| | |
|---|---|
| **Ảnh cần chụp** | `docs/report/images/hinh-5-d5-functional-26-ca.png` — phần cuối kết quả E1 (các dòng `AG-*` và dòng Tổng hợp `falsePositives: 0`). Tuỳ chọn (bước E2): `hinh-5-d5b-giao-dien-qua-waf.png`, `hinh-5-d5c-giao-dien-bi-chan.png`, `hinh-5-d5d-log-yeu-cau-trinh-duyet.png` |
| **Thuyết minh** | "Quan trọng không kém là WAF không chặn nhầm người dùng thật. 26 thao tác hợp lệ gồm cả luồng của kỹ thuật viên: nhận việc, đổi trạng thái, bình luận có dấu tiếng Việt và ký tự đặc biệt — đều đi qua, 0 ca bị chặn nhầm. Lưu ý: em phải cho phép phương thức PATCH, vì mặc định WAF chặn PATCH mà ứng dụng cần nó để nhận việc." |

---

## Kết thúc demo và đưa hệ thống về trạng thái chuẩn

Để chạy tiếp các giai đoạn khác (cấu hình hardened + WAF, paranoia 1):
```bash
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
```

Các lệnh `--only` và `functional.mjs` để lại vài ticket/bình luận chứa chuỗi tấn công mẫu trong DB lab. Nếu cần dữ liệu sạch cho lần quay sau, dùng `bash docker/scripts/reset-db.sh` (**xóa toàn bộ dữ liệu lab**, phải gõ `yes` xác nhận).

## Tóm tắt thời lượng

| Bước | Nội dung | Thời lượng |
|---|---|:-:|
| A | Không WAF: yêu cầu tấn công lọt qua | 25 s |
| B | Bật WAF | 20 s |
| C | Cùng yêu cầu bị chặn 403 | 25 s |
| D | Log audit: Rule ID, anomaly score, URI, hành động | 30 s |
| E | Luồng hợp lệ 26/26, 0 chặn nhầm | 20 s |
| | **Tổng** | **≈ 2 phút** |

Lệnh `until … sleep 2` ở bước A1, B1 chờ hệ thống sẵn sàng; khi quay video có thể cắt/tua nhanh đoạn chờ.

## Xử lý sự cố nhanh

| Hiện tượng | Cách xử lý |
|---|---|
| `Không có ca: …` | Sai mã ca; script in danh sách mã hợp lệ (ví dụ `A-SQLI2`, `A-XSS1`) |
| `Không có bản ghi audit cho X-Test-Id=…` | Chưa bật WAF (làm lại bước B) hoặc yêu cầu không kích hoạt luật và trả 2xx (ModSecurity chỉ ghi giao dịch đáng chú ý) |
| `Đăng nhập … thất bại (429)` | Đang ở cấu hình hardened: giới hạn 10 lần đăng nhập/phút; chờ hơn 1 phút rồi chạy lại, hoặc dùng baseline như trong kịch bản |
| `Đăng nhập … thất bại (0) … fetch failed` | Hệ thống chưa sẵn sàng hoặc cổng 8080 bị chiếm; kiểm tra `docker compose ps` |
| Lệnh `docker` báo lỗi `input/output error` hoặc không kết nối | Ổ đĩa đầy hoặc Docker Desktop chưa chạy; khởi động lại Docker Desktop |
