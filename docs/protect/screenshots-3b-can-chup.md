# Ảnh chụp màn hình THẬT cần chụp — GĐ3b (vá code và hardening, chương 5.2)

Mọi ảnh phải là **ảnh chụp thật** từ lab, không dựng lại từ văn bản. Lưu vào `docs/report/images/` đúng tên dưới đây (số hình tiếp nối Hình 5.1–5.14 của chương 5.1). Mục NIST CSF 1.1 ghi ở cột cuối để gắn chú thích.

> **Lưu ý:** mọi lệnh dưới đây chạy ở thư mục gốc `D:\An Ninh Mang\itdesk` (Git Bash: `cd "/d/An Ninh Mang/itdesk"`). Nếu gặp `Cannot find module '...ackend\docker\waf	ests\detection.mjs'` nghĩa là terminal đang đứng trong `backend/`: chạy `cd ..` rồi thử lại.

**Chuẩn bị chung** (Git Bash, thư mục `D:\An Ninh Mang\itdesk`, Docker Desktop đang chạy, terminal rộng ≥ 160 cột, chụp cả thanh tiêu đề và đồng hồ):

```bash
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened ps
```

Lưu ý chung:
- Ở hardened, `/auth/*` giới hạn 10 lần/phút/IP: chờ **hơn 60 giây** giữa các ảnh có đăng nhập.
- **Không để lộ mật khẩu**: không chụp nội dung `backend/.env.*`; lệnh dùng `grep … | cut` chỉ hiện lệnh, không hiện giá trị.
- Trình diệt virus (Avast) có thể cách ly tệp chứa chuỗi webshell: các mẫu thử trong repo đã là nội dung vô hại.
- Mọi ảnh dưới đây có thể chụp ngay (kết quả quét lại 17/11 đã có). **Không tạo ảnh dựng**; nếu kết quả khác mô tả, dùng kết quả thật và báo để sửa tài liệu.

| # | Tên tệp | Mục NIST |
|---|---|---|
| 1 | `hinh-5-15a-npm-audit-truoc.png` | ID.RA-1, PR.IP-12 |
| 2 | `hinh-5-23-npm-audit.png` | ID.RA-1, PR.IP-12 |
| 3 | `hinh-5-24-zap-sau.png` | DE.CM-8, PR.IP-12 |
| 4 | `hinh-5-19-upl2-415.png` | PR.DS-1, PR.DS-2 |
| 5 | `hinh-5-20-upload-rejected.png` | PR.DS-2, DE.AE-3 |
| 6 | `hinh-5-15-db-vai-tro.png` | PR.AC-4 |
| 7 | `hinh-5-16-db-bi-tu-choi.png` | PR.AC-4, PR.DS-1 |
| 8 | `hinh-5-21-header-csp.png` | PR.IP-1, PR.DS-2 |
| 9 | `hinh-5-17-khoa-423-429.png` | PR.AC-1 |
| 9b | `hinh-5-18-khoa-423-429-web.png` (giao diện báo tài khoản bị khóa, tùy chọn) | PR.AC-1 |
| 10 | `hinh-5-22-giao-dien-sau-csp.png` | PR.IP-1 |
| 11 | `hinh-5-25-bang-truoc-sau.png` | PR.IP-12, ID.RA-5 |
| 12 | `hinh-5-26-baseline-kiem-nhanh.png` | PR.IP-1 |

---

## Ảnh 1 — `hinh-5-15a-npm-audit-truoc.png`: `npm audit` trước vá (mốc GĐ2)
- **Ngữ cảnh:** kết quả GĐ2 đã lưu sẵn, không cần chạy lại.
- **Lệnh:** `tail -n 30 docs/identify/scans/npm-audit-backend.txt`
- **Phải thấy:** các cảnh báo thư viện backend, dòng tổng kết cuối (số lỗ hổng theo mức). Đây là bản không giới hạn `--omit=dev`; để so sánh công bằng, ghi chú dưới ảnh số liệu **production**: backlog ghi `npm audit --omit=dev` backend **4 lỗ hổng** trước vá (đối chiếu `docs/identify/scans/npm-audit-backend-prod.json` trước khi chú thích).
- **Mục NIST:** ID.RA-1 (nhận diện lỗ hổng tài sản), PR.IP-12 (quản lý lỗ hổng).

## Ảnh 2 — `hinh-5-23-npm-audit.png`: `npm audit` sau vá
- **Ngữ cảnh:** sau khi nâng `bcrypt` 5.1.1 → 6.0.0 (LIB-01). Cần có mạng để `npm audit` hỏi registry.
- **Lệnh (chạy ở thư mục gốc `itdesk`, dùng ngoặc để KHÔNG đổi thư mục của terminal):** `(cd backend && npm audit --omit=dev)`
- **Phải thấy:** chỉ còn **1 lỗ hổng** (`zod`, đã chấp nhận rủi ro, R-12) theo backlog mục 7.2; không còn `tar`/`node-pre-gyp`. Nếu số khác, **dùng số thật trên ảnh** và sửa chương 5.2.
- **Mục NIST:** ID.RA-1, PR.IP-12.

## Ảnh 3 — `hinh-5-24-zap-sau.png`: báo cáo ZAP sau vá
- **Ngữ cảnh:** đã quét ngày 17/11/2026 ở hardened + WAF; báo cáo HTML có sẵn, **không cần quét lại** để chụp.
- **Cách chụp:** mở tệp `docs/protect/raw/after-3b/hardened-waf/zap-baseline.html` bằng trình duyệt (Chrome/Edge), cuộn tới bảng **Summary of Alerts**. Chụp thêm một ảnh nhỏ cho `zap-api.html` nếu muốn (ghi chú dưới ảnh).
- **Phải thấy (đã kiểm):** trang web: **1 Medium** ("CSP: style-src unsafe-inline", 3 URL) và **1 Informational** ("Modern Web Application"), **không còn** 4 cảnh báo Low (COEP/COOP/CORP/Permissions Policy). Đối chiếu bản "trước" ở Hình 4.3 (1 Medium, 4 Low, 3 Info). Ở API: 1 Low ("Unexpected Content-Type", 12 URL) và 1 Informational ("Client Error", 88).
- **Mục NIST:** DE.CM-8 (quét lỗ hổng), PR.IP-12.

## Ảnh 4 — `hinh-5-19-upl2-415.png`: ca A-UPL2 trả 415
- **Ngữ cảnh:** hardened + WAF, đã đăng nhập tự động bởi script (nhân viên thử nghiệm).
- **Lệnh (Git Bash):**
  ```bash
  node docker/waf/tests/detection.mjs chup-upl2 --only A-UPL2 | grep '^\['
  ```
- **Phải thấy:** một dòng `[A-UPL2] … -> HTTP 415 | LỌT QUA WAF, ỨNG DỤNG từ chối (HTTP 4xx) | score=0 | rules=- …`. Ghi chú dưới ảnh: trước vá cùng ca trả 201.
- **Mục NIST:** PR.DS-1, PR.DS-2 (kiểm tra dữ liệu tải lên), PR.IP-1.

## Ảnh 5 — `hinh-5-20-upload-rejected.png`: dòng `upload_rejected` trong audit log
- **Ngữ cảnh:** chụp ngay sau ảnh 4.
- **Lệnh (Git Bash):**
  ```bash
  docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "select action, metadata, created_at from audit_logs where action='upload_rejected' order by id desc limit 3"
  ```
- **Phải thấy:** dòng mới nhất `upload_rejected` với `metadata` có `"reason": "executable_content"`, `"mime": "text/plain"`, `"size": 34`; thời gian trùng ảnh 4. Đây là bằng chứng 415 do **nội dung** (không phải đuôi tệp hay dung lượng).
- **Mục NIST:** PR.DS-2, DE.AE-3 (sự kiện có thể dùng cho Detect).

## Ảnh 6 — `hinh-5-15-db-vai-tro.png`: vai trò DB quyền tối thiểu
- **Ngữ cảnh:** hardened đang chạy; dùng vai trò bootstrap `itdesk` qua socket trong container (không cần mật khẩu, không lộ gì).
- **Lệnh (Git Bash):**
  ```bash
  docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "select rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication from pg_roles where rolname like 'itdesk%' order by 1"
  ```
- **Phải thấy:** `itdesk` là superuser, cả bốn cột `t` (vai trò bootstrap, chỉ dùng lúc khởi tạo); `itdesk_app` và `itdesk_backup` đều `f` ở cả bốn cột.
- **Mục NIST:** PR.AC-4 (quyền truy cập theo nguyên tắc tối thiểu).

## Ảnh 7 — `hinh-5-16-db-bi-tu-choi.png`: thao tác trái phép bị từ chối
- **Ngữ cảnh:** kết nối bằng `itdesk_app`; mật khẩu lấy từ file env bằng `grep … | cut` nên **không hiện trên màn hình** (chỉ chụp lệnh và kết quả).
- **Lệnh (Git Bash):**
  ```bash
  export PGP="$(grep ^APP_DB_PASSWORD= backend/.env.hardened | cut -d= -f2-)"
  for q in "delete from audit_logs" "update audit_logs set action='x'" "create table ke_tan_cong (i int)" "drop table users" "select * from schema_migrations"; do
    echo ">>> $q"; docker exec -e PGPASSWORD="$PGP" itdesk-db-1 psql -U itdesk_app -d itdesk -c "$q"
  done
  unset PGP
  ```
- **Phải thấy:** cả 5 lệnh đều `ERROR` (đã chạy thử 16/11): `permission denied for table audit_logs` (2 lệnh đầu), `permission denied for schema public` (`create table`), `must be owner of table users` (`drop table`), `permission denied for table schema_migrations`; không có dòng nào in mật khẩu. Tránh chụp lịch sử lệnh của terminal có chứa giá trị biến.
- **Mục NIST:** PR.AC-4, PR.DS-1 (giữ nguyên vẹn audit log).

## Ảnh 8 — `hinh-5-21-header-csp.png`: header của trang tĩnh
- **Ngữ cảnh:** hardened + WAF, không cần đăng nhập.
- **Lệnh (Git Bash):**
  ```bash
  curl -sI http://localhost:8080/ | grep -iE "^(HTTP|content-security-policy|permissions-policy|cross-origin|x-content-type|x-frame|referrer)"
  ```
- **Phải thấy:** `Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-…'; … frame-ancestors 'none'`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`. Không có `Strict-Transport-Security` (chưa có TLS): nêu rõ ở chú thích.
- **Mục NIST:** PR.IP-1, PR.DS-2.

## Ảnh 9 — `hinh-5-17-khoa-423-429.png`: đăng nhập sai nhiều lần → 423 rồi 429
- **Ngữ cảnh:** hardened (qua WAF). Dùng tài khoản thử nghiệm `employee8@itdesk.local` với mật khẩu **sai** (không cần biết mật khẩu thật). Chờ hơn 60 giây trước khi chạy để cửa sổ giới hạn IP được làm mới.
- **Lệnh (Git Bash):**
  ```bash
  for i in $(seq 1 12); do
    curl -s -o /tmp/r.json -w "lan $i: HTTP %{http_code} " -X POST http://localhost:8080/api/auth/login \
      -H 'content-type: application/json' -d '{"email":"employee8@itdesk.local","password":"Sai-mat-khau-123"}'
    grep -o '"code":"[A-Z_]*"' /tmp/r.json
  done
  ```
- **Phải thấy (đã chạy thử 16/11):** lần 1–5: `401 UNAUTHENTICATED`; lần 6–10: `423 ACCOUNT_LOCKED`; lần 11–12: `429 RATE_LIMITED`.
- **Dọn sau khi chụp:** mở khóa tài khoản để không ảnh hưởng demo: `docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "update users set failed_login_count=0, locked_until=null where email='employee8@itdesk.local'"` (hoặc đăng nhập admin → trang Người dùng → mở khóa; hoặc `docker/scripts/reset-db.sh --yes`).
- **Mục NIST:** PR.AC-1 (quản lý xác thực; giới hạn dò mật khẩu).

## Ảnh 10 — `hinh-5-22-giao-dien-sau-csp.png`: giao diện vẫn hoạt động sau khi bật CSP
- **Ngữ cảnh:** trình duyệt, `http://localhost:8080`, đăng nhập `agent1@itdesk.local` (mật khẩu demo ở `README.md` mục 4), vào Dashboard hoặc danh sách ticket (có biểu đồ).
- **Cách chụp:** chụp toàn cửa sổ trình duyệt; nếu mở được DevTools (F12) → tab **Console**, chụp thêm để thấy **không có** lỗi `Refused to …` của CSP. Nếu không mở được F12 thì chụp riêng giao diện và ghi chú "đã kiểm Console không có lỗi CSP khi nghiệm thu 16/11".
- **Phải thấy:** dashboard/danh sách ticket hiển thị đầy đủ (biểu đồ, bảng), thanh địa chỉ `localhost:8080`; Console không có lỗi CSP.
- **Mục NIST:** PR.IP-1 (cấu hình bảo mật không làm hỏng chức năng).

## Ảnh 11 — `hinh-5-25-bang-truoc-sau.png`: bảng so sánh trước/sau
- **Ngữ cảnh:** chụp từ tệp tài liệu, không cần chạy lệnh.
- **Cách chụp:** mở `docs/protect/before-after.md` trong VS Code (xem trước Markdown: `Ctrl+Shift+V`), cuộn tới **mục 1.1** (bảng quét ứng dụng và hạ tầng) và/hoặc **mục 3** (điểm rủi ro). Chụp phần bảng thấy rõ cột TRƯỚC/SAU.
- **Phải thấy:** ZAP web 1 Medium/4 Low/3 Info → 1 Medium/0 Low/1 Info; `npm audit` backend production 4 → 1; điểm rủi ro tổng **152 → 72** ở cuối bảng mục 3.
- **Mục NIST:** PR.IP-12, ID.RA-5.

## Ảnh 12 — `hinh-5-26-baseline-kiem-nhanh.png`: kiểm nhanh chế độ baseline sau vá
- **Ngữ cảnh:** kết quả đã chạy ngày 17/11/2026; chụp từ tệp kết quả, **không cần dựng lại baseline**.
- **Lệnh (Git Bash):**
  ```bash
  node -e "const c=require('./docs/protect/raw/after-3b/baseline/checks.json');const n=s=>c.results.filter(r=>r.status===s).length;console.log('Baseline sau vá — Pass:',n('Pass'),'Fail:',n('Fail'),'Info:',n('Info'));console.log(c.results.filter(r=>['D6','D8a','D8b','D8c','D5d'].includes(r.id)).map(r=>r.id+' '+r.status).join(' | '))"
  node -e "const j=require('./docs/protect/raw/after-3b-baseline-functional.json');console.log('Ca hợp lệ (baseline):',JSON.stringify(j.summary||j.tong||j).slice(0,160))"
  ```
- **Phải thấy:** `Pass: 8 Fail: 9 Info: 1` (baseline cố ý dễ dãi, bằng GĐ2), `D6 Pass` (ma trận phân quyền 106/106), `D8a/b/c Pass`, `D5d Pass`; 26/26 ca hợp lệ. Ghi chú dưới ảnh: ứng dụng khởi động, đăng nhập và tạo ticket bình thường sau bản vá.
- **Mục NIST:** PR.IP-1 (cấu hình không làm hỏng chức năng).

---

**Thứ tự chụp gợi ý (để tránh dính giới hạn tần suất):** ảnh 1, 2, 3, 11, 12, 6, 7, 8 (không đăng nhập) → ảnh 10 (trình duyệt) → chờ 60 giây → ảnh 4, 5 → chờ 60 giây → ảnh 9 → dọn tài khoản.

**Sau khi chụp:** thêm một dòng vào `docs/report/images/README.md` cho từng tệp (hình, nguồn), và đánh dấu đã chụp ở bảng đầu tệp này.
