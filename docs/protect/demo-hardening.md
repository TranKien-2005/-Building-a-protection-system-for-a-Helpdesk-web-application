# Kịch bản demo GĐ3b — vá code và hardening (khoảng 1 phút 15 giây)

Dành cho đoạn "Protect: vá code, thử lại" của video (CLAUDE.md, Giai đoạn 8, mục 4). Chạy trên **Git Bash (Windows)**, tại thư mục gốc repo, **chỉ với hệ thống lab** (dữ liệu giả). Dùng cấu hình **hardened + WAF** (paranoia 1).

Các lệnh đã được chạy thử nguyên văn ngày 17/11/2026; mã `X-Test-Id`, thời gian và UUID sẽ khác mỗi lần.

> **QUAN TRỌNG khi quay:** bản vá nằm trong **mã nguồn chung** của baseline và hardened, nên ca upload bây giờ bị từ chối ở **cả hai** chế độ. Không thể "tái hiện lỗi cũ" bằng cách đổi chế độ. Phần "trước" được chứng minh bằng **kết quả thô đã lưu** (`docs/protect/raw/waf-on-hardened-detection.json`, ca `A-UPL2`: HTTP **201**) — mở tệp đó ở Bước 1 để đối chiếu.

**Thuật ngữ (nói 1 câu khi cần):**
- **415 Unsupported Media Type**: máy chủ từ chối vì loại/nội dung tệp không được phép.
- **Quyền tối thiểu (least privilege)**: tài khoản chỉ có đúng quyền cần thiết, không hơn.
- **`npm audit`**: công cụ liệt kê lỗ hổng đã biết của thư viện Node.js.

## 0. Chuẩn bị trước khi quay (không đưa vào video)

1. Mở Docker Desktop, chờ **Engine running**.
2. Git Bash:
   ```bash
   cd "/d/An Ninh Mang/itdesk"
   clear
   docker compose -f docker-compose.yml -f docker-compose.waf.yml --env-file backend/.env.hardened up -d
   until curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/health | grep -q 200; do sleep 2; done
   ```
3. Phóng to terminal (≥ 150 cột), tăng cỡ chữ. Ảnh chụp nên có cả thanh tiêu đề.
4. **Chờ hơn 60 giây** sau lần chạy cuối có đăng nhập (giới hạn 10 lần/phút/IP ở hardened).
5. Đóng cửa sổ có chứa nội dung file `backend/.env.*`. Không mở các file này trong khi quay.

---

## Bước 1 — Ca upload từng lọt WAF nay bị từ chối (khoảng 30 giây)

**Lệnh 1a — mở bằng chứng "trước" (kết quả thô đã lưu):**
```bash
node -e "const r=require('./docs/protect/raw/waf-on-hardened-detection.json').results.find(r=>r.id==='A-UPL2');console.log('TRƯỚC vá:',r.id,'HTTP',r.status,'->',r.blockedBy==='lot'?'LỌT QUA tới ứng dụng':r.blockedBy)"
```
**Mong đợi:** `TRƯỚC vá: A-UPL2 HTTP 201 -> LỌT QUA tới ứng dụng`

**Lệnh 1b — chạy lại đúng ca đó sau vá:**
```bash
node docker/waf/tests/detection.mjs demo-hardening --only A-UPL2 | grep '^\['
```
**Mong đợi (1 dòng):**
```
[A-UPL2] Tải lên nội dung <?php trong tệp .txt -> HTTP 415 | LỌT QUA WAF, ỨNG DỤNG từ chối (HTTP 4xx) | score=0 | rules=- | X-Test-Id=<UUID>
```
(WAF không có Rule ID vì CRS không đọc nội dung tệp; **ứng dụng** mới là lớp từ chối.)

**Lệnh 1c — bằng chứng lý do là NỘI DUNG, nằm trong audit log:**
```bash
docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "select action, metadata, created_at from audit_logs where action='upload_rejected' order by id desc limit 1"
```
**Mong đợi:** một dòng `upload_rejected` với `{"mime": "text/plain", "size": 34, "reason": "executable_content"}`.

| | |
|---|---|
| **📸 CHỤP ẢNH 1** | `docs/report/images/hinh-5-19-upl2-415.png` — dòng kết quả 1b (thấy `HTTP 415` và `ỨNG DỤNG từ chối`). Nếu được, chụp cả dòng 1a phía trên để thấy "trước 201 → sau 415". |
| **📸 CHỤP ẢNH 2** | `docs/report/images/hinh-5-20-upload-rejected.png` — kết quả lệnh 1c (thấy `reason: executable_content`). |
| **Thuyết minh** | "Trước khi vá, tệp văn bản chứa thẻ mã PHP lọt qua cả WAF, vì WAF không đọc nội dung tệp: kết quả HTTP 201. Sau khi vá ở tầng ứng dụng, cùng yêu cầu đó nhận HTTP 415. Nhật ký kiểm toán ghi rõ lý do là 'nội dung thực thi được', và sự kiện mới này sẽ được dùng ở bước giám sát." |
| **NIST** | PR.DS-1, PR.DS-2, PR.IP-1 |

---

## Bước 2 — Vai trò cơ sở dữ liệu quyền tối thiểu (khoảng 25 giây)

**Lệnh 2a — vai trò và cờ đặc quyền:**
```bash
docker exec itdesk-db-1 psql -U itdesk -d itdesk -c "select rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication from pg_roles where rolname like 'itdesk%' order by 1"
```
**Mong đợi:** `itdesk` (vai trò khởi tạo) cả bốn cột `t`; `itdesk_app` và `itdesk_backup` đều `f` ở cả bốn cột.

**Lệnh 2b — ứng dụng bị chiếm cũng không xóa/sửa được nhật ký (mật khẩu lấy từ file env, KHÔNG hiện trên màn hình):**
```bash
P="$(grep ^APP_DB_PASSWORD= backend/.env.hardened | cut -d= -f2- | tr -d '\r"')"
for q in "delete from audit_logs" "update audit_logs set action='x'" "create table ke_tan_cong (i int)" "drop table users"; do
  echo ">>> $q"; docker exec -e PGPASSWORD="$P" itdesk-db-1 psql -U itdesk_app -d itdesk -c "$q" 2>&1
done
unset P
```
**Mong đợi (đã chạy thật):**
```
>>> delete from audit_logs
ERROR:  permission denied for table audit_logs
>>> update audit_logs set action='x'
ERROR:  permission denied for table audit_logs
>>> create table ke_tan_cong (i int)
ERROR:  permission denied for schema public
>>> drop table users
ERROR:  must be owner of table users
```

| | |
|---|---|
| **📸 CHỤP ẢNH 3** | `docs/report/images/hinh-5-15-db-vai-tro.png` — kết quả lệnh 2a. |
| **📸 CHỤP ẢNH 4** | `docs/report/images/hinh-5-16-db-bi-tu-choi.png` — kết quả lệnh 2b (4 dòng `ERROR`). Chỉ chụp phần kết quả; **không** chụp nội dung biến `P`. |
| **Thuyết minh** | "Trước đây ứng dụng kết nối cơ sở dữ liệu bằng tài khoản siêu quản trị. Bây giờ nó chạy bằng tài khoản chỉ có quyền đọc, thêm, sửa dữ liệu nghiệp vụ. Nếu kẻ tấn công chiếm được ứng dụng, họ vẫn không xóa được bảng nhật ký, không tạo hay xóa được bảng. Cả bốn thao tác này đều bị từ chối." |
| **NIST** | PR.AC-4, PR.DS-1 |

---

## Bước 3 — Quản lý lỗ hổng thư viện: `npm audit` trước và sau (khoảng 20 giây)

**Lệnh 3a — TRƯỚC (kết quả GĐ2 đã lưu, thư viện chạy thật — production):**
```bash
node -e "const m=require('./docs/identify/scans/npm-audit-backend-prod.json').metadata.vulnerabilities;console.log('TRƯỚC (backend, production):',JSON.stringify(m))"
```
**Mong đợi:** `TRƯỚC (backend, production): {"info":0,"low":0,"moderate":0,"high":3,"critical":1,"total":4}`

**Lệnh 3b — SAU (chạy trực tiếp; cần có mạng):**
```bash
(cd backend && npm audit --omit=dev)
```
**Mong đợi:** chỉ còn **1** lỗ hổng mức high ở `zod` (đã chấp nhận rủi ro, giải thích ở báo cáo); không còn `tar`, `@mapbox/node-pre-gyp`, `bcrypt` trong danh sách.

| | |
|---|---|
| **📸 CHỤP ẢNH 5** | `docs/report/images/hinh-5-15a-npm-audit-truoc.png` — kết quả lệnh 3a. |
| **📸 CHỤP ẢNH 6** | `docs/report/images/hinh-5-23-npm-audit.png` — kết quả lệnh 3b. |
| **Thuyết minh** | "Quét thư viện lần đầu cho thấy 4 lỗ hổng ở phần chạy thật, trong đó có một mức nghiêm trọng, do thư viện băm mật khẩu cũ. Em nâng cấp thư viện này; mật khẩu cũ vẫn đăng nhập được. Kết quả còn 1 lỗ hổng ở thư viện kiểm tra dữ liệu, em đã phân tích là khó khai thác với ứng dụng này nên ghi vào rủi ro còn lại." |
| **NIST** | ID.RA-1, PR.IP-12 |

---

## Tổng kết 10 giây (lời nói, không cần lệnh)

"WAF chặn các tấn công dạng chuỗi, nhưng không thấy nội dung tệp, không hiểu phân quyền hay vòng đời token. Phần đó được vá ở ứng dụng và cơ sở dữ liệu. Hai lớp bổ sung cho nhau."

---

## Nhắc chụp ảnh (tick khi xong)

| ☐ | Ảnh | Tệp lưu | Lệnh |
|---|---|---|---|
| ☐ | 1 | `hinh-5-19-upl2-415.png` | 1a + 1b |
| ☐ | 2 | `hinh-5-20-upload-rejected.png` | 1c |
| ☐ | 3 | `hinh-5-15-db-vai-tro.png` | 2a |
| ☐ | 4 | `hinh-5-16-db-bi-tu-choi.png` | 2b |
| ☐ | 5 | `hinh-5-15a-npm-audit-truoc.png` | 3a |
| ☐ | 6 | `hinh-5-23-npm-audit.png` | 3b |

Các ảnh còn lại của GĐ3b (header CSP, khóa 423/429, giao diện sau CSP, ZAP sau vá, bảng trước/sau, kiểm tra baseline) xem `docs/protect/screenshots-3b-can-chup.md`. **Tuyệt đối không dùng ảnh dựng**: nếu một lệnh cho kết quả khác bảng "Mong đợi", dùng kết quả thật và báo lại để sửa tài liệu.

## Sự cố thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| Lệnh 1b trả `429` | Chờ hơn 60 giây rồi chạy lại (giới hạn 10 lần/phút/IP). |
| `docker compose` báo `Thiếu APP_DB_PASSWORD` | Thiếu biến trong `backend/.env.hardened` (xem `docs/handoff-cho-ban-B.md` mục 1). |
| Lệnh 1c không có dòng nào | Chưa chạy 1b; hoặc DB đã `reset-db.sh`. Chạy lại 1b. |
| Lệnh 3b báo lỗi mạng | `npm audit` cần Internet; dùng kết quả thô `docs/protect/raw/after-3b/npm-audit/backend-prod.txt` và nói rõ đó là kết quả đã lưu. |
| Avast cách ly tệp thử | Mẫu thử trong repo là nội dung vô hại; nếu bị chặn, thêm thư mục repo vào ngoại lệ hoặc bỏ qua bước. |
