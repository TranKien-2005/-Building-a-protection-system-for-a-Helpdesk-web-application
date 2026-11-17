# Chương 6. Phát hiện (Detect)

**NIST CSF 1.1:** DE.CM-1 (giám sát mạng), DE.CM-7 (giám sát hoạt động bất thường), DE.AE-2 (phân tích sự kiện được phát hiện), DE.AE-5 (ngưỡng cảnh báo sự cố); liên quan PR.PT-1 (ghi và lưu nhật ký). Đầu vào: sổ rủi ro GĐ2 (R-01, R-09), các sự kiện kiểm toán của GĐ1/GĐ3b và nhật ký WAF của GĐ3a.

> Bản nháp (17/11/2026). Số liệu lấy từ các lần chạy thật trong lab (`docs/detect/raw/`). Các hình là ảnh chụp thật từ lab ngày 17/11/2026 (kịch bản ở `docs/detect/demo-detect.md`); việc nhận cảnh báo trên Telegram thật đã được xác nhận ngày 17/11.

## 6.1 Mục tiêu và phạm vi

Ở chương Identify, rủi ro R-09 ("chưa có cảnh báo/giám sát") được xếp mức Trung bình: sự kiện bảo mật chỉ nằm trong nhật ký, không ai được báo. Chức năng Detect trả lời câu hỏi "khi có hành vi đáng ngờ, người trực có biết đủ sớm không?" bằng ba việc: (1) bảo đảm nhật ký đầy đủ, (2) đặt ngưỡng để phân biệt hành vi bình thường và đáng ngờ, (3) gửi cảnh báo tới điện thoại qua bot Telegram. Phạm vi là hệ thống lab; chỉ **phát hiện và báo**, việc phản ứng (chặn IP, khóa tài khoản) thuộc chương Respond.

## 6.2 Nguồn dữ liệu giám sát (PR.PT-1, DE.CM-1)

| Nguồn | Nội dung | Bật từ |
|---|---|---|
| Audit log ứng dụng (bảng `audit_logs` và log JSON `app.log`) | Đăng nhập thành công/sai, khóa tài khoản, từ chối quyền (403), đổi vai trò, xem ticket mật, tải lên bị từ chối, đổi mật khẩu, vượt giới hạn tần suất… Cùng một hàm ghi ra cả hai nơi | GĐ1; mở rộng ở GĐ3b (sự kiện mới `upload_rejected`, `token_revoked`, `login_failed` với `reason=bad_current_password`, `rate_limited` theo email) |
| Audit log ModSecurity (JSON, mỗi dòng một giao dịch) | Yêu cầu bị WAF chặn: IP client, URI, mã phản hồi, Rule ID, điểm bất thường | GĐ3a (`MODSEC_AUDIT_ENGINE: RelevantOnly`, định dạng JSON) |

![Hình 6.1](images/hinh-6-1-audit-logs-ung-dung.png)

*Hình 6.1: Thống kê sự kiện trong bảng `audit_logs` (`select action, count(*) … group by action`): đăng nhập sai/thành công, từ chối quyền, khóa tài khoản, đổi vai trò, tải lên bị từ chối… Đây là bằng chứng audit log ứng dụng đã bật. Audit log WAF xem Hình 5.5 và 5.6.*


Hai điểm cần lưu ý khi dùng nguồn dữ liệu này: (a) giới hạn tần suất **theo IP** chỉ có trong log JSON (theo đường dẫn), còn giới hạn quên mật khẩu **theo email** có ở cả `audit_logs`; bộ phát hiện xử lý cả hai dạng; (b) audit log WAF ghi cả header `Authorization` (xem 6.7).

## 6.3 Thiết kế bộ phát hiện (DE.AE-2)

Bộ phát hiện là chương trình Node.js không phụ thuộc thư viện ngoài (`docker/detect/`), chạy trên máy host, **chỉ đọc** log của hai container (`docker exec … tail`, mỗi giây một lần, chỉ phần mới) và không ghi vào ứng dụng hay cơ sở dữ liệu:

```
api  ─► app.log ─┐
                 ├─► detect.mjs ─► rules.mjs (R1–R7: cửa sổ trượt + thời gian im lặng) ─► console / tệp JSON / Telegram
waf  ─► audit.json ┘
```

Mỗi dòng log được chuẩn hóa thành sự kiện (loại, thời điểm, IP, người dùng, lý do), rồi qua bộ quy tắc. Quy tắc theo ngưỡng dùng **cửa sổ trượt** theo thời điểm của sự kiện; sau mỗi cảnh báo ngưỡng, cùng khóa **im lặng** 120 giây để không gửi dồn dập. Thiết kế tách quy tắc ra khỏi phần đọc log nên kiểm thử được bằng dữ liệu mẫu, không cần Docker.

## 6.4 Quy tắc và ngưỡng cảnh báo (DE.CM-7, DE.AE-5)

| Mã | Điều kiện (mặc định) | Mức | Căn cứ chọn ngưỡng |
|---|---|---|---|
| R1 WAF chặn nhiều | ≥ 5 yêu cầu bị WAF chặn từ cùng IP trong 60 giây | CAO | Một yêu cầu bị chặn có thể là quét thử; năm yêu cầu trong một phút cho thấy tấn công có chủ đích |
| R2 Dò mật khẩu | ≥ 5 lần đăng nhập sai từ cùng IP trong 300 giây (**không** đếm đổi mật khẩu sai) | CAO | Bằng ngưỡng khóa tài khoản (5 lần) |
| R3 Tài khoản bị khóa | Mỗi lần `account_locked`; ghi nguồn: đăng nhập sai hay đổi mật khẩu sai | CAO | Khóa tài khoản luôn đáng chú ý; nguồn quyết định cách ứng phó |
| R4 Nhiều lần 403 | ≥ 5 lần bị từ chối quyền của cùng người dùng trong 300 giây | TRUNG BÌNH | Người dùng thật hiếm khi gọi sai quyền nhiều lần |
| R5 Đổi vai trò | Mỗi lần `role_changed`; đổi lên quản trị là NGHIÊM TRỌNG | CAO / NGHIÊM TRỌNG | Hành vi hiếm và có tác động lớn: báo mọi lần |
| R6 Lạm dụng mật khẩu / giới hạn tần suất | (a) ≥ 3 lần nhập sai mật khẩu hiện tại khi đổi mật khẩu; (b) ≥ 3 lần bị 429 theo IP trong 60 giây; (c) quên mật khẩu vượt ngưỡng theo email | TRUNG BÌNH | Dấu hiệu dò mật khẩu bằng token đã bị đánh cắp hoặc làm ngập hộp thư |
| R7 Tải tệp bị từ chối | Tệp chứa mã thực thi hoặc nội dung không khớp loại: báo ngay; sai loại/đuôi: ≥ 3 lần trong 300 giây | CAO / TRUNG BÌNH | Tệp chứa mã thực thi là dấu hiệu rõ ràng |

Quy tắc **tách** đổi mật khẩu sai khỏi đăng nhập sai (R2 và R6): nếu gộp, người dùng đổi mật khẩu sai vài lần sẽ bị báo như đang dò mật khẩu đăng nhập. Sự kiện `token_revoked` và `login_success` chỉ ghi nhận, không cảnh báo. Ngưỡng đổi được bằng biến môi trường `DETECT_*`; các giá trị trên là giá trị mặc định cho lab và cần chỉnh theo lưu lượng thật khi triển khai.

## 6.5 Cảnh báo qua Telegram (DE.AE-5)

Cảnh báo gửi bằng bot Telegram (API `sendMessage`), văn bản thường, gồm: mức độ, mã và tên quy tắc, mô tả, IP, thời điểm (giờ Việt Nam) và mục NIST. Mã thông báo bot và chat id chỉ lấy từ biến môi trường trong tệp cục bộ bị `.gitignore`, không có trong mã nguồn hay tài liệu. Cảnh báo **không** chứa token đăng nhập, header hay mật khẩu (có kiểm thử). Lỗi gửi không làm dừng bộ phát hiện; cảnh báo vẫn có ở console và tệp JSON.

```
🔴 [CAO] R2 - Dò mật khẩu đăng nhập
5 lần đăng nhập sai trong 300 giây, lý do gần nhất: bad_password.
IP: 172.18.0.1
Thời điểm sự kiện: 17:36:35 17/11/2026 (giờ VN)
NIST CSF 1.1: DE.CM-1, DE.AE-2
Hệ thống: ITDesk (lab)
```

![Hình 6.2](images/hinh-6-2-telegram-r7-r5.png)

*Hình 6.2: Cảnh báo nhận trên Telegram (17/11/2026, giờ Việt Nam): tin kiểm tra kết nối, rồi R7 (tải lên tệp chứa mã thực thi) và hai tin R5 (đổi vai trò người dùng #6 từ employee sang agent và ngược lại), mỗi tin có mức độ, IP, thời điểm và mục NIST.*

![Hình 6.3](images/hinh-6-3-telegram-r2-r3.png)

*Hình 6.3: Tiếp theo: R2 (5 lần đăng nhập sai trong 300 giây) và R3 (tài khoản #8 bị khóa tạm thời, nguồn: đăng nhập sai nhiều lần), cùng thời điểm 18:36:30.*


## 6.6 Thử nghiệm và kết quả

Phương pháp: chạy bộ phát hiện song song với bộ tạo sự kiện thử (`docker/detect/trigger-events.mjs`) trong lab (hardened + WAF). Bộ tạo sự kiện dùng tài khoản demo, từ chối chạy với địa chỉ không phải máy cục bộ và mô phỏng đúng các hành vi ở bảng 6.4.

| Hạng mục | Kết quả |
|---|---|
| Kiểm thử đơn vị (quy tắc và Telegram với máy chủ giả) | **14/14 đạt** — Hình 6.4 |
| Đầu-cuối, chạy đủ 6 kịch bản (`trigger-events.mjs all`) | **7/7 quy tắc kích hoạt**; 9 cảnh báo (R1, R4, R5 ×2, R7, R6 ×2, R2, R3) |
| Độ trễ từ lúc sự kiện được ghi đến lúc có cảnh báo (lần chạy đủ) | nhỏ nhất **91 ms**, trung vị **440 ms**, lớn nhất **1.809 ms** (R1; audit WAF chỉ có độ phân giải giây) |
| Lần chạy thứ hai có gửi Telegram qua **máy chủ Telegram giả** cục bộ (R1, R7, R5 ×2, R2, R3) | **6/6** tin được gửi đúng URL, chat id và nội dung; độ trễ 510–2.728 ms |
| Gửi Telegram thật | Tin kiểm tra kết nối **đã đến điện thoại** (bot và chat id đúng). Cảnh báo thật xem dòng kế |
| Demo có gửi Telegram **thật** (R7, R5 ×2, R2, R3) | **5/5 cảnh báo được gửi, 0 lỗi** và nhận đủ trên Telegram; độ trễ nhỏ nhất 687 ms, trung vị 997 ms, lớn nhất 2.084 ms (`alerts-quay-demo.jsonl`) |

![Hình 6.4](images/hinh-6-4-kiem-thu-14-14.png)

*Hình 6.4: Kết quả 14 kiểm thử đơn vị của bộ quy tắc và phần gửi Telegram: 14/14 đạt, 0 lỗi.*

![Hình 6.5](images/hinh-6-5-detect-hai-cua-so.png)

*Hình 6.5: Chạy thử đầu-cuối: cửa sổ bên phải tạo ba nhóm hành vi đáng ngờ (R7, R5, R2); cửa sổ bên trái là bộ phát hiện, in cảnh báo R7, R5 ×2, R2, R3 và dòng tổng kết 13 sự kiện, 5 cảnh báo, 5 tin Telegram gửi thành công, 0 lỗi.*

![Hình 6.6](images/hinh-6-6-do-tre.png)

*Hình 6.6: Độ trễ từ lúc sự kiện được ghi đến lúc có cảnh báo của lần chạy demo: R7 997 ms, R5 1.894 ms và 687 ms, R2 861 ms, R3 2.084 ms.*


Ví dụ theo thời gian (lần chạy đủ): 6 yêu cầu bị WAF chặn lúc 10:31:03 → cảnh báo R1 lúc 10:31:04; 5 lần đăng nhập sai, lần thứ sáu nhận 423 lúc 10:36:35 → cảnh báo R2 và R3 lúc 10:36:36. Mục tiêu "cảnh báo đến đúng lúc" (trong vài giây) đạt ở mức console và máy chủ Telegram giả; độ trễ của chính Telegram ngoài Internet không đo được trong lab.

## 6.7 Rủi ro còn lại và hạn chế

- **Audit log WAF chứa header `Authorization`** (token JWT của từng yêu cầu). Ai đọc được tệp này có thể dùng token còn hạn (30 phút ở hardened, thu hồi khi đổi mật khẩu). Bộ phát hiện không sao chép header vào cảnh báo, nhưng **chưa làm** việc che trường này khi ghi log hoặc hạn chế quyền đọc volume nhật ký: ghi vào rủi ro còn lại, đề xuất xử lý ở bước Respond/hardening.
- R1 và R2 đếm theo IP: khi thử từ chính máy host, mọi yêu cầu có cùng IP cổng Docker (`172.18.0.1`); tấn công từ nhiều IP, mỗi IP ít yêu cầu, không đạt ngưỡng.
- Trạng thái nằm trong bộ nhớ: khởi động lại thì mất bộ đếm; chỉ xử lý sự kiện mới từ lúc khởi động.
- Đọc log bằng `docker exec` mỗi giây phù hợp lab; môi trường thật cần thu log tập trung.
- Ngưỡng là giá trị mặc định cho lab, chưa hiệu chỉnh theo lưu lượng thật; chưa đo tỷ lệ cảnh báo nhầm trên dữ liệu bình thường dài hạn.
- Chưa có cảnh báo cho hành vi hợp lệ nhưng đáng chú ý (ví dụ xem nhiều ticket mật): sự kiện `confidential_ticket_viewed` mới chỉ được ghi nhận.

## 6.8 Ánh xạ NIST CSF 1.1

| Mục NIST | Việc đã làm | Bằng chứng |
|---|---|---|
| **PR.PT-1** Ghi và lưu nhật ký | Audit log ứng dụng (`audit_logs` chỉ thêm, `app.log`) và audit log WAF dạng JSON | `docs/detect/README.md` mục 2; Hình 6.1, 5.5, 5.6 |
| **DE.CM-1** Giám sát mạng | Đọc liên tục log WAF; R1 | `rules.mjs` (R1); `docs/detect/raw/alerts-e2e.jsonl` |
| **DE.CM-7** Giám sát hoạt động bất thường | R4 (403), R5 (đổi vai trò), R7 (tải tệp) | như trên; 14/14 kiểm thử |
| **DE.AE-2** Phân tích sự kiện | Chuẩn hóa log, tách đăng nhập sai và đổi mật khẩu sai, ghi nguồn khóa tài khoản (R2, R3, R6) | `rules.mjs`; kiểm thử R2/R3/R6 |
| **DE.AE-5** Ngưỡng cảnh báo sự cố | Ngưỡng R1–R7 và thời gian im lặng, đổi được bằng cấu hình; cảnh báo Telegram | Mục 6.4–6.5; 7/7 quy tắc kích hoạt |
