# Kịch bản quay video: RESPOND + RECOVER (khoảng 3–4 phút)

Chỉ chạy trong lab. Mỗi lệnh gõ trong **Git Bash** tại thư mục `/d/HELPDESK/helpdesk`.

---

## BƯỚC 0. Chuẩn bị (KHÔNG quay)

**0.1. Bật hệ thống**
```bash
cd /d/HELPDESK/helpdesk
docker compose -f docker-compose.yml -f docker-compose.waf.yml -f docker-compose.respond.yml -f docker-compose.recover.yml --env-file backend/.env.hardened up -d
docker ps --format '{{.Names}}\t{{.Status}}'
```
Phải thấy **6 container `healthy`**: db, api, web, waf, fail2ban, backup. Nếu `localhost:8080` báo 502 thì chạy `docker restart itdesk-web-1`.

**0.2. Làm sạch lab**
```bash
node docker/respond/respond.mjs reset
rm -f backups/.incident.json
```
Sau đó **chờ 1 phút** rồi mới quay.

**0.3. Sắp xếp màn hình**
```
┌──────────────────────┬──────────────────────┐
│ Git Bash 1 (trên)    │                      │
│ Bộ phát hiện GĐ4     │   Trình duyệt        │
├──────────────────────┤   localhost:8080     │
│ Git Bash 2 (dưới)    │   (đã đăng nhập      │
│ Gõ lệnh demo         │    admin)            │
└──────────────────────┴──────────────────────┘
          Telegram Web: cửa sổ nhỏ góc phải
```
- Phóng chữ terminal lên (`Ctrl` + `+`) để video dễ đọc.
- Trình duyệt: đăng nhập `admin@itdesk.local` / `Lab#Itdesk2026`, mở sẵn trang **Ticket**.
- Telegram Web (web.telegram.org): mở chat với bot.
- **Không** mở tệp `docker/detect/.env.detect` khi quay vì tệp này chứa token.
- Cả hai cửa sổ Git Bash đều chạy `cd /d/HELPDESK/helpdesk`.

**0.4. Bắt đầu quay:** `Win + Shift + R`, chọn toàn màn hình, bật **micro**.

---

## PHẦN 1. RESPOND (khoảng 1,5 phút)

| # | Làm gì | Nói gì | Chụp ảnh |
|---|---|---|---|
| 1 | **Git Bash 1:** `node docker/detect/detect.mjs` | "Phần Respond. Bộ phát hiện GĐ4 đang theo dõi log. Fail2ban đọc cùng log đó để tự chặn IP vi phạm." | |
| 2 | **Git Bash 2:** `node docker/respond/respond.mjs status` | "Hiện chưa có IP nào bị chặn." | Hình 7.1 |
| 3 | `node docker/respond/respond.mjs attack login` | "Một máy kiểm thử trong lab dò mật khẩu tài khoản employee4. Năm lần đầu bị từ chối 401. Đến lần thứ năm, Fail2ban chặn IP này trong chưa đầy một giây. Từ đó mọi yêu cầu, kể cả yêu cầu hợp lệ, đều nhận 403." | Hình 7.2 |
| 4 | Chỉ vào Telegram | "Điện thoại nhận cảnh báo dò mật khẩu, tài khoản bị khóa, và tin báo Fail2ban đã chặn IP." | Hình 7.3 |
| 5 | `node docker/respond/respond.mjs status`, rồi F5 trình duyệt | "IP vi phạm đã nằm trong danh sách chặn của WAF, còn người dùng hợp lệ vẫn dùng bình thường." | Hình 7.4 |
| 6 | `docker logs --since 3m itdesk-waf-1 2>&1 \| grep -E "forbidden by rule\|fail2ban-reload"` | "Log WAF ghi lại các yêu cầu bị từ chối." | Hình 7.5 |
| 7 | Mở `docs/respond/incidents/INC-20261117-01/bien-ban.md`, bấm `Ctrl+Shift+V` | "Nhóm thu bằng chứng tự động và lập biên bản theo 4 bước của NIST SP 800-61: phát hiện, ngăn chặn, loại bỏ, khôi phục." | Hình 7.6 |
| 8 | `node docker/respond/respond.mjs enable-user employee4@itdesk.local`, rồi `node docker/respond/respond.mjs unban <IP ở bước 3>` | "Xác nhận không có đăng nhập thành công, rồi mở khóa tài khoản và gỡ chặn. Phần này ứng với RS.AN-1, RS.MI-1, RS.CO-2." | Hình 7.7 |

Ở bước 8, `<IP ở bước 3>` là IP in ở dòng đầu kết quả của bước 3, ví dụ `172.19.0.8`. Bấm `Ctrl+C` ở **Git Bash 1** để dừng bộ phát hiện.

---

## PHẦN 2. RECOVER (khoảng 2 phút)

| # | Làm gì | Nói gì | Chụp ảnh |
|---|---|---|---|
| 1 | `ls backups; tail -3 backups/backup.log` | "Phần Recover. Hệ thống tự sao lưu CSDL và tệp đính kèm 5 phút một lần, bằng tài khoản chỉ có quyền đọc, mỗi bản có mã băm SHA-256." | Hình 8.1 |
| 2 | Trình duyệt: mở 1 ticket có bình luận và tệp đính kèm | "Đây là dữ liệu bình thường." | |
| 3 | `bash docker/recover/simulate-incident.sh` | "Em mô phỏng sự cố: kẻ xấu có quyền CSDL sửa mọi ticket, xóa bình luận và tệp đính kèm. Trước đó có một ticket mới được tạo sau bản sao lưu cuối." | Hình 8.2 |
| 4 | F5 trình duyệt | "Toàn bộ ticket đã bị sửa, bình luận và tệp mất hết." | Hình 8.3 |
| 5 | `bash docker/recover/restore.sh` | "Script khôi phục kiểm tra mã băm bản sao lưu, giữ lại nhật ký sự cố, dừng ứng dụng, khôi phục CSDL và tệp, kiểm tra toàn vẹn, rồi bật lại hệ thống." | Hình 8.4 |
| 6 | Dừng ở khối **KẾT QUẢ** | "RTO, tức thời gian khôi phục, khoảng 15 giây. RPO là dữ liệu phát sinh sau bản sao lưu cuối: ở đây mất đúng 1 ticket. Kiểm tra toàn vẹn đạt." | Hình 8.5 |
| 7 | F5 trình duyệt, mở lại ticket ở bước 2 | "Dữ liệu và tệp đính kèm đã trở lại." | Hình 8.6 |
| 8 | Chỉ vào Telegram | "Nhóm nhận thông báo bắt đầu và hoàn tất khôi phục. Phần này ứng với RC.RP-1, RC.CO-3 và PR.IP-4." | Hình 8.7 |

**Dừng quay:** bấm Stop trên thanh của Snipping Tool.

---

## Lưu ảnh chụp

Lưu ảnh vào `docs/report/images/` theo đúng các tên sau:

| Hình | Tên tệp |
|---|---|
| 7.1 | `hinh-7-1-fail2ban-san-sang.png` |
| 7.2 | `hinh-7-2-tan-cong-bi-chan.png` |
| 7.3 | `hinh-7-3-telegram-chan-ip.png` |
| 7.4 | `hinh-7-4-status-ip-bi-chan.png` |
| 7.5 | `hinh-7-5-waf-tu-choi.png` |
| 7.6 | `hinh-7-6-bien-ban.png` |
| 7.7 | `hinh-7-7-go-chan.png` |
| 8.1 | `hinh-8-1-ban-sao-luu.png` |
| 8.2 | `hinh-8-2-su-co.png` |
| 8.3 | `hinh-8-3-giao-dien-sau-su-co.png` |
| 8.4 | `hinh-8-4-khoi-phuc.png` |
| 8.5 | `hinh-8-5-rto-rpo.png` |
| 8.6 | `hinh-8-6-giao-dien-sau-khoi-phuc.png` |
| 8.7 | `hinh-8-7-telegram-recover.png` |

## Dựng trên Descript

1. Tải video lên Descript và chờ nó chép lời.
2. Bật **Studio Sound** để lọc tạp âm.
3. Xóa chữ ở những chỗ vấp và "ờ, à" để cắt video.
4. Bật **Captions** để có phụ đề.
5. Thêm chú thích chữ trên màn hình: "RESPOND – RS.MI-1" và "RECOVER – RC.RP-1".

## Gặp lỗi khi quay

| Hiện tượng | Cách xử lý |
|---|---|
| Trình duyệt hoặc lệnh báo 502 | `docker restart itdesk-web-1` |
| Kết quả `attack login` có nhiều lỗi 429 | Bạn chạy lại quá nhanh: chạy `node docker/respond/respond.mjs reset`, chờ 1 phút |
| Trình duyệt của bạn nhận 403 | IP máy bạn bị chặn: `node docker/respond/respond.mjs unban --all` |
| Muốn quay lại từ đầu | Làm lại bước 0.2 |
