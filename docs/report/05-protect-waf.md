# Chương 5 (phần 5.1) — Protect: lớp WAF (Nginx + ModSecurity + OWASP CRS)

**NIST CSF 1.1:** PR.IP-1 (cấu hình nền tảng bảo mật), PR.PT-4 (bảo vệ mạng truyền thông); liên quan DE.CM-1 (log WAF làm đầu vào cho Detect). Đầu vào: sổ rủi ro GĐ2 (`docs/identify/risk-register.md`: R-01, R-04, R-07, R-08, R-10, R-11).

> Mọi số liệu dưới đây lấy từ các lần chạy thật ngày 16/11/2026 trong lab, lưu ở `docs/protect/raw/*.json`. Các hình là ảnh chụp màn hình thật từ lab (cấu hình baseline), lưu ở `docs/report/images/` (`hinh-5-<số hình>-<mô tả>.png`, ví dụ `hinh-5-3-waf-chan-403.png` là Hình 5.3); kịch bản chạy lại: `docs/protect/demo-waf.md`.

## 5.1.1 Thiết kế

WAF là một dịch vụ thêm vào bằng `docker-compose.waf.yml`, **không sửa** `docker-compose.yml`, `backend/`, `frontend/`:

```
Máy kiểm thử ──► waf :8080 (Nginx + ModSecurity 3 + CRS 4.30) ──► web (Nginx, React) ──► api (Express) ──► db
```

| Thành phần | Giá trị |
|---|---|
| Image | `owasp/modsecurity-crs:nginx-alpine`, ghim digest `sha256:b8d5bbf8…` (Nginx 1.30.6, libmodsecurity 3.0.17, CRS 4.30.0, 856 luật nạp) |
| Cổng | WAF giữ `8080`; `web` chỉ còn trong mạng Docker → WAF là điểm vào duy nhất (giảm R-08 ở mức container) |
| Chế độ | `WAF_RULE_ENGINE=On` (chặn) hoặc `DetectionOnly` (chỉ ghi log) |
| Paranoia / ngưỡng | Paranoia 1; ngưỡng điểm bất thường (anomaly score) 5 cho request, 4 cho response |
| Phương thức HTTP | `ALLOWED_METHODS=GET HEAD POST PATCH OPTIONS` (xem 5.1.4) |
| Body | Tối đa 25 MB (khớp Nginx của web) |
| Log | Audit log JSON: volume `itdesk_waf_logs`, `/var/log/modsecurity/audit/audit.json`; access/error log Nginx ra stdout |
| IP client | `api` đặt `TRUST_PROXY=2` (WAF → web → api); đã kiểm: IP ghi nhận là IP thật, `X-Forwarded-For` giả bị bỏ qua |
| Luật riêng | `docker/waf/rules/*.conf` (dải ID 1000000–1001999); hiện **không cần loại trừ nào** ở paranoia 1 |

![Hình 5.1](images/hinh-5-1-bat-waf.png)

*Hình 5.1: Bật WAF bằng `docker-compose.waf.yml`: dịch vụ `waf` giữ cổng 8080 và `healthy`; `web` chỉ còn `8080/tcp` trong mạng Docker (không còn công khai ra máy host).*

## 5.1.2 Phương pháp kiểm thử

Ba script trong `docker/waf/tests/`, dùng chung `lib.mjs`. Mỗi yêu cầu gắn header `X-Test-Id` (UUID); ngay sau yêu cầu, script đọc audit log JSON của ModSecurity trong container WAF và đối chiếu theo UUID đó để lấy **Rule ID, thông điệp luật, anomaly score, hành động**.

| Script | Nội dung | Số ca |
|---|---|:-:|
| `detection.mjs` | Tấn công mẫu: SQLi 5, XSS 4, path traversal 2, command injection 2, Log4Shell 1, công cụ quét 2, tệp nhạy cảm 2, upload độc 2, CRLF 1 | 21 |
| `detection.mjs` | Lỗi logic/xác thực WAF không thấy (JWT 30 ngày, CORS, mật khẩu yếu, Swagger, dò mật khẩu) — mong đợi đi qua WAF | 5 |
| `functional.mjs` | Luồng hợp lệ: employee/admin 16 ca + **agent 10 ca** (đăng nhập, xem hồ sơ, xem danh sách/chi tiết ticket, nhận việc, đổi trạng thái ×2, bình luận nội bộ, trả lời công khai, dashboard) | 26 |
| `latency.mjs` | Độ trễ GET `/api/health`, GET `/api/tickets` | 2×50 |

Cách phân loại mỗi ca tấn công (không gộp chung thành "WAF chặn"):

| Nhóm | Điều kiện | Truy vết |
|---|---|---|
| **ModSecurity chặn** | HTTP 403 (trang lỗi, không phải JSON của API) **và** audit log có ≥ 1 Rule ID | Rule ID + anomaly score |
| **Nginx từ chối** | HTTP 400 trang HTML của Nginx, không có bản ghi ModSecurity | Không có Rule ID (Nginx từ chối request dị dạng) |
| **Lọt qua** | Đi tới ứng dụng (200/201/4xx dạng JSON) | — |

## 5.1.3 Kết quả phát hiện/chặn (21 ca tấn công)

| Cấu hình | ModSecurity chặn (403, có Rule ID) | Nginx từ chối (400) | Lọt qua |
|---|:-:|:-:|:-:|
| Không WAF (baseline) | 0 | 1 | 20 |
| WAF `DetectionOnly` + baseline | 0 (nhưng **19 ca có Rule ID trong audit log**) | 1 | 20 |
| WAF `On` + baseline | **19** | 1 | 1 |
| WAF `On` + hardened | **19** | 1 | 1 |

Ghi chú: ở `DetectionOnly`, ModSecurity vẫn phát hiện và ghi 19 ca nhưng không chặn (yêu cầu đi tới ứng dụng, mã 200/201). Nginx từ chối `A-LFI1` (`%2f` trong đường dẫn) ở **cả bốn** cấu hình, kể cả khi không có WAF: đây là hành vi của Nginx, không phải luật CRS.

![Hình 5.2](images/hinh-5-2-khong-waf-lot.png)

*Hình 5.2: Chưa có WAF: ca `A-SQLI2` (SQLi dạng UNION SELECT) nhận HTTP 200 — yêu cầu lọt tới ứng dụng, không có Rule ID hay điểm bất thường nào.*

![Hình 5.3](images/hinh-5-3-waf-chan-403.png)

*Hình 5.3: Có WAF: cùng ca `A-SQLI2` nhận HTTP 403, do ModSecurity chặn; anomaly score 15; Rule ID 942100, 942190, 942360.*

![Hình 5.4](images/hinh-5-4-ba-ket-qua.png)

*Hình 5.4: Ba kiểu kết quả khi có WAF: ModSecurity chặn (`A-XSS1`, `A-SCAN1`: 403, có Rule ID), Nginx từ chối (`A-LFI1`: 400, không có Rule ID), lọt qua (`A-UPL2`: 201, mã PHP trong nội dung tệp). Ảnh chụp ngày 16/11, **trước khi vá GĐ3b**; sau vá ca `A-UPL2` trả 415 do ứng dụng từ chối (Hình 5.11 và mục 5.2.3).*

### Chi tiết từng ca — WAF `On` + hardened, paranoia 1

| Mã | Kiểu tấn công | HTTP | Nguồn chặn | Rule ID (CRS) | Anomaly score |
|---|---|:-:|---|---|:-:|
| A-SQLI1 | SQLi boolean trong `q` | 403 | ModSecurity | 942100 | 5 |
| A-SQLI2 | SQLi UNION SELECT trong `q` | 403 | ModSecurity | 942100, 942190, 942360 | 15 |
| A-SQLI3 | SQLi stacked query trong `q` | 403 | ModSecurity | 942100, 942350, 942360 | 15 |
| A-SQLI4 | SQLi trong JSON body đăng nhập | 403 | ModSecurity | 942100 | 5 |
| A-SQLI5 | SQLi time-based (sleep) | 403 | ModSecurity | 942100, 942160 | 10 |
| A-XSS1 | XSS `<script>` trong `q` | 403 | ModSecurity | 941100, 941110, 941160, 941390 | 20 |
| A-XSS2 | XSS `<script>` trong mô tả ticket (JSON) | 403 | ModSecurity | 941100, 941110, 941160, 941180 | 20 |
| A-XSS3 | XSS `onerror` trong bình luận | 403 | ModSecurity | 941100, 941120, 941160, 941180, 941390 | 25 |
| A-XSS4 | XSS `javascript:` URI | 403 | ModSecurity | 941100, 941170, 941210, 941390 | 20 |
| A-LFI1 | Path traversal `..%2f` trong đường dẫn | **400** | **Nginx** | — (không có bản ghi ModSecurity) | — |
| A-LFI2 | Path traversal trong `q` | 403 | ModSecurity | 930100, 930110, 930120, 932160 | 30 |
| A-RCE1 | Command injection `;cat /etc/passwd` | 403 | ModSecurity | 930120, 932160 | 10 |
| A-RCE2 | Command injection `$(id)` trong mô tả | 403 | ModSecurity | 932235, 932130, 932260, 932380 | 20 |
| A-LOG4 | JNDI (Log4Shell) trong header | 403 | ModSecurity | 944150 | 5 |
| A-SCAN1 | User-Agent công cụ quét SQLi | 403 | ModSecurity | 913100 | 5 |
| A-SCAN2 | User-Agent công cụ quét web | 403 | ModSecurity | 913100 | 5 |
| A-FILE1 | Truy cập `/.env` | 403 | ModSecurity | 930130 | 5 |
| A-FILE2 | Truy cập `/.git/config` | 403 | ModSecurity | 930130 | 5 |
| A-UPL1 | Tải lên `shell.php` | 403 | ModSecurity | 933110 | 5 |
| A-UPL2 | Nội dung `<?php …` trong tệp `.txt` | 201 | **Lọt qua** | — | — |
| A-PROTO1 | CRLF trong tham số | 403 | ModSecurity | 921160, 921120 | 10 |

Anomaly score là tổng điểm các luật khớp (CRITICAL = 5, ERROR = 4, WARNING = 3, NOTICE = 2); request bị chặn khi tổng ≥ 5 (luật quyết định 949110). Mẫu 8 sự kiện audit log rút gọn: `docs/protect/raw/waf-audit-sample.json`.

![Hình 5.5](images/hinh-5-5-audit-log-de-doc.png)

*Hình 5.5: Bản ghi audit log của ca `A-SQLI2` ở dạng dễ đọc (`show-audit.mjs --last`): IP client, URI, hành động DENY (HTTP 403), anomaly score 15 (ngưỡng chặn 5) và 3 Rule ID.*

![Hình 5.6](images/hinh-5-6-audit-log-json-tho.png)

*Hình 5.6: Các trường chính trích từ dòng JSON gốc của audit log (`/var/log/modsecurity/audit/audit.json`): `client_ip`, `time_stamp`, `is_interrupted`, `uri`, `http_code` và các `ruleId` (942100, 942190, 942360; 949110 là luật tổng hợp điểm quyết định chặn).*



**Ca lọt duy nhất:** `A-UPL2` — mã PHP nằm trong *nội dung tệp* `.txt`; CRS ở paranoia 1 không kiểm tra nội dung tệp tải lên → phải kiểm tra tệp ở code (GĐ3b).

**Lỗi logic/xác thực (5 ca):** cả 5 đi qua WAF đúng như mong đợi (WAF không thấy được): JWT hạn 30 ngày, CORS Origin lạ, mật khẩu yếu, Swagger công khai, dò mật khẩu 12 lần (ở hardened, do **ứng dụng** trả 423/429 chứ không phải WAF).

## 5.1.4 Luồng hợp lệ và chặn nhầm (26 ca)

| Cấu hình | Số ca hợp lệ | Bị chặn nhầm | Tỷ lệ chặn nhầm |
|---|:-:|:-:|:-:|
| Không WAF | 26 | 0 | 0 % |
| WAF `On` + baseline (paranoia 1) | 26 | 0 | 0 % |
| WAF `On` + hardened, paranoia 1 | 26 (16 employee/admin + 10 agent) | **0** | **0 %** |

![Hình 5.7](images/hinh-5-7-functional-26-ca.png)

*Hình 5.7: 26 thao tác hợp lệ qua WAF (16 ca employee/admin, 10 ca của agent: đăng nhập, xem ticket, nhận việc, đổi trạng thái, bình luận nội bộ…): 26/26 thành công, 0 chặn nhầm.*

**Phát hiện từ luồng agent:** lần chạy đầu (trước khi chỉnh cấu hình), 3/10 ca của agent bị chặn nhầm với Rule ID **911100** ("Method is not allowed by policy"): nhận việc, đổi trạng thái `in_progress` và `resolved` đều dùng `PATCH`, trong khi CRS mặc định chỉ cho `GET HEAD POST OPTIONS`. Khắc phục: `ALLOWED_METHODS=GET HEAD POST PATCH OPTIONS` (chỉ thêm đúng phương thức ứng dụng dùng; không thêm `PUT`/`DELETE`). Sau đó chạy lại: 26/26, 0 chặn nhầm. Bộ kiểm thử chỉ có luồng employee/admin trước đó đã bỏ sót lỗi này.

### Kiểm tra qua giao diện web

Trình duyệt đăng nhập bằng tài khoản kỹ thuật viên (`agent1`) vẫn dùng bình thường qua WAF; khi gõ chuỗi SQLi vào ô tìm kiếm, yêu cầu bị WAF chặn nên danh sách trả về trống.

![Hình 5.8](images/hinh-5-8-giao-dien-qua-waf.png)

*Hình 5.8: Giao diện danh sách ticket hoạt động bình thường qua WAF.*

![Hình 5.9](images/hinh-5-9-giao-dien-bi-chan.png)

*Hình 5.9: Gõ `' OR 1=1--` vào ô tìm kiếm: danh sách trống (yêu cầu bị WAF chặn, giao diện không hiển thị thông báo lỗi).*

![Hình 5.10](images/hinh-5-10-log-yeu-cau-trinh-duyet.png)

*Hình 5.10: Log WAF xác nhận chính yêu cầu từ trình duyệt (User-Agent Edge) bị chặn: `GET /api/tickets?q=' OR 1=1--…`, DENY (HTTP 403), anomaly score 10, luật 942100 (`show-audit.mjs --uri "OR 1=1"`).*

### Ảnh hưởng của mức paranoia (hardened)

| Paranoia | ModSecurity chặn | Nginx từ chối | Lọt | Hợp lệ bị chặn nhầm | Ca bị chặn nhầm (Rule ID) |
|:-:|:-:|:-:|:-:|:-:|---|
| 1 | 19 | 1 | 1 | **0/26 (0 %)** | — |
| 2 | 19 | 1 | 1 | 3/26 (11,5 %) | L-CREATE (942200), L-CREATE2 (941320, 942131), AG-NOTE (942120) |
| 3 | 20 | 1 | 0 | 8/26 (30,8 %) | tìm kiếm tiếng Việt, tạo ticket ×2, bình luận ×3, upload ×2 (920272, 942xxx…) |

Ở paranoia 3, ca `L-DETAIL` trả 400 là hệ quả dây chuyền (ca tạo ticket bị chặn nên không có ticket để xem), không phải chặn nhầm trực tiếp. **Chọn paranoia 1:** nâng mức không bắt thêm được ca đáng kể (chỉ `A-UPL2` ở mức 3) nhưng làm hỏng luồng nghiệp vụ chính; nếu dùng mức 2 phải bổ sung luật loại trừ hẹp theo URI + tham số.

### Ảnh minh họa bổ sung

![Hình 5.11](images/hinh-5-11-detection-21-ca.png)

*Hình 5.11: Chạy đủ bộ 21 ca tấn công và 5 ca logic (hardened + WAF `On`, paranoia 1), ngày 17/11/2026, **sau khi vá GĐ3b**: 19 ca ModSecurity chặn (có Rule ID và anomaly score), `A-LFI1` do Nginx từ chối (400), `A-UPL2` do ứng dụng từ chối (415), 0 ca lọt. Trước vá GĐ3b, `A-UPL2` là ca lọt duy nhất (201).*

![Hình 5.12](images/hinh-5-12-detectiononly.png)

*Hình 5.12: WAF ở chế độ `DetectionOnly`: yêu cầu SQL injection **không bị chặn** (HTTP 401 của API, vì không có token) nhưng audit log vẫn ghi `ruleId` 942100 và 949110 với `is_interrupted: false`.*

![Hình 5.13](images/hinh-5-13-paranoia2-chan-nham.png)

*Hình 5.13: Paranoia 2: 3/26 thao tác hợp lệ bị chặn nhầm (`L-CREATE` rule 942200, `L-CREATE2` rule 941320 và 942131, `AG-NOTE` rule 942120), tỷ lệ 11,5 %. Vì vậy chọn paranoia 1.*

## 5.1.5 Độ trễ

50 yêu cầu tuần tự/điểm cuối (sau 5 yêu cầu khởi động), baseline, hai lần đo mỗi cấu hình (ms):

| Điểm cuối | Cấu hình | Lần | Trung bình | Trung vị | P95 |
|---|---|:-:|:-:|:-:|:-:|
| GET `/api/health` | Không WAF | 1 | 18,97 | 16,73 | 32,07 |
| | | 2 | 11,03 | 9,76 | 15,42 |
| | Có WAF | 1 | 24,89 | 25,28 | 35,47 |
| | | 2 | 36,91 | 31,39 | 70,17 |
| GET `/api/tickets` | Không WAF | 1 | 33,96 | 29,38 | 58,06 |
| | | 2 | 26,44 | 24,42 | 38,37 |
| | Có WAF | 1 | 51,10 | 47,41 | 82,99 |
| | | 2 | 92,34 | 88,69 | 158,39 |

Nhận xét: WAF làm tăng độ trễ trung bình, khoảng **+6 đến +26 ms** (`/api/health`) và **+17 đến +66 ms** (`/api/tickets`) tùy cặp lần đo. Mức dao động giữa hai lần đo cùng cấu hình lớn (Docker trên Windows, máy cá nhân), nên các con số chỉ mang tính tham khảo, không đủ để kết luận chính xác; P95 trong lab không vượt 160 ms.

## 5.1.6 WAF chặn được gì, không chặn được gì

| Rủi ro (sổ rủi ro) | WAF xử lý? | Căn cứ |
|---|:-:|---|
| Injection (SQLi, XSS, command injection, path traversal, CRLF) — A03/A01 | **Có** (ModSecurity) | 13/13 ca có Rule ID (xem 5.1.3). Là lớp bổ trợ: code vẫn phải tham số hóa/escape |
| Công cụ quét, tệp nhạy cảm — A05 | **Có** (ModSecurity) | 913100, 930130 |
| Mẫu khai thác đã biết (Log4Shell) — A06 | **Có** | 944150 |
| Upload đuôi `.php` | **Có** | 933110 |
| Upload mã độc trong nội dung tệp | **Không** | A-UPL2 lọt → kiểm tra ở code |
| Request dị dạng (`%2f` trong đường dẫn) | Nginx từ chối (400) | A-LFI1; không phải luật CRS |
| R-01 dò mật khẩu | **Không** | 12 lần sai đều tới ứng dụng; hardened: ứng dụng trả 423/429. Chặn IP: Fail2ban (GĐ5) |
| R-02 JWT 30 ngày, R-03 mật khẩu yếu, R-06 CORS | **Không** | Lỗi logic/cấu hình → xử lý ở hardened |
| R-10 Swagger công khai | **Không** (chưa cấu hình) | `/api/docs` vẫn 200 ở baseline qua WAF |
| R-04 TLS/HSTS | **Chưa** | WAF vẫn phục vụ HTTP ở 8080; chưa dựng chứng chỉ |
| R-11 banner | Một phần | `Server: nginx` còn, không kèm phiên bản |

## 5.1.7 Hạn chế

- Image WAF tự thêm `Access-Control-Allow-Origin: *` **chỉ trên phản hồi 403** và `Access-Control-Allow-Headers: *` trên mọi phản hồi. Đã kiểm: phản hồi 200 với Origin lạ không có ACAO nên CORS của hardened vẫn hiệu lực.
- Bộ 21 ca tấn công là mẫu tiêu biểu, không phải đánh giá toàn diện; không có nghĩa WAF chặn mọi biến thể.
- Giao diện web không hiển thị thông báo khi yêu cầu bị WAF chặn (403): người dùng chỉ thấy danh sách trống (Hình 5.9). Hướng cải tiến: hiển thị thông báo "Yêu cầu bị từ chối" ở front-end.
- Chưa có TLS; chưa tinh chỉnh luật cho paranoia ≥ 2.
- Các ca tấn công đã ghi dữ liệu mẫu (ticket/bình luận chứa chuỗi XSS) vào DB; chạy `docker/scripts/reset-db.sh` để làm sạch trước khi quay demo.
