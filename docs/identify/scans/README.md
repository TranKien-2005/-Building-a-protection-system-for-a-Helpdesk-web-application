# Kết quả quét thô — Giai đoạn 2 (Identify)

Mọi lệnh chỉ nhắm vào container của dự án trên máy lab (`host.docker.internal:8080` và mạng Docker `itdesk_default`). Không có thay đổi nào với mã nguồn ứng dụng.

## Công cụ và phiên bản

| Công cụ | Phiên bản | Cách chạy |
|---|---|---|
| Nmap | 7.98 | image `instrumentisto/nmap:latest` (digest `sha256:96f6ed19…`) |
| OWASP ZAP | 2.17.0 | image `ghcr.io/zaproxy/zaproxy:stable` (digest `sha256:9624669d…`) |
| npm / Node (máy host) | npm 10.9.3 / Node v22.19.0 | chạy `npm audit` trực tiếp trên máy host |
| Docker | 29.7.2 (Docker Desktop, Windows 11) | — |

## Thời điểm

| Hạng mục | Baseline | Hardened |
|---|---|---|
| Nmap | 15/11/2026 03:02 UTC (10:02 giờ VN) | 15/11/2026 11:45 UTC (18:45 giờ VN) |
| ZAP baseline + API | 15/11/2026 11:41–11:43 UTC (18:41 giờ VN) | 15/11/2026 11:46–11:48 UTC (18:46 giờ VN) |
| Kiểm tra cấu hình/phân quyền (D1–D10) | 15/11/2026 03:04–03:08 UTC (10:04 giờ VN) | xem `hardened/checks.json` (trường `startedAt`) |
| `npm audit` | 15/11/2026 ~02:59 UTC (09:59 giờ VN) — dùng chung cho hai chế độ | |

`npm audit` chỉ phụ thuộc vào `package-lock.json`; hai chế độ dùng cùng mã nguồn và cùng lockfile nên kết quả giống nhau (lưu một bộ ngay trong thư mục `scans/`).

## Khởi động từng chế độ (chạy từ thư mục gốc dự án)

```bash
# BASELINE (giữ volume hiện có)
docker compose --env-file backend/.env.baseline up -d

# HARDENED (xóa volume cũ, seed lại)
docker compose --env-file backend/.env.baseline down -v
docker compose --env-file backend/.env.hardened up -d
```

> Trên máy nhóm, các tệp env hiện có tên `backend/.env.baseline`, `backend/.env.hardened` (không có dấu chấm đầu); README/compose ghi `backend/.env.*`. Điều chỉnh đường dẫn cho phù hợp.

## Lệnh đã chạy (thay `<mode>` bằng `baseline` hoặc `hardened`)

Trên Git Bash (Windows) cần `export MSYS_NO_PATHCONV=1` và dùng `$(pwd -W)` để gắn volume.

**A. Nmap**

```bash
W="$(pwd -W)/docs/identify/scans/<mode>"
# Từ ngoài vào (cổng công khai của máy host)
docker run --rm -v "$W:/out" instrumentisto/nmap -sV -p 8080,4000 \
  -oN /out/nmap-external.txt -oX /out/nmap-external.xml host.docker.internal
# Từ bên trong mạng Docker tới các container
docker run --rm --network itdesk_default -v "$W:/out" instrumentisto/nmap -sV \
  -p 80,443,3000,4000,5432,8080 -oN /out/nmap-internal.txt -oX /out/nmap-internal.xml web api db
```

**B. OWASP ZAP** (chạy trong thư mục `scans/<mode>`)

```bash
# Quét baseline thụ động trang web (spider tối đa 2 phút)
docker run --rm -v "$(pwd -W):/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py -t http://host.docker.internal:8080 -m 2 -J zap-baseline.json -r zap-baseline.html -I
# Quét API theo OpenAPI (không đăng nhập; tối đa 4 phút)
docker run --rm -v "$(pwd -W):/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:stable \
  zap-api-scan.py -t /zap/wrk/openapi-export.json -f openapi -T 4 -J zap-api.json -r zap-api.html -I
```

- `openapi-export.json` được xuất từ `backend/src/utils/openapi.js` ở chế độ baseline (Swagger bật); chế độ hardened dùng lại đúng tệp này vì Swagger tắt. Tệp mô tả 20 đường dẫn (`/health`, `/auth/*`, `/tickets/*`, `/admin/*`...). ZAP API scan chạy **không đăng nhập** nên các endpoint cần token chủ yếu trả `401` và không bị thử sâu.
- Tham số `-I` làm ZAP không trả mã lỗi khi có cảnh báo (để lấy đủ báo cáo).

**C. npm audit** (chạy trong `backend/` và `frontend/`, lưu vào `scans/`)

```bash
npm audit --json                  > scans/npm-audit-<backend|frontend>.json
npm audit                         > scans/npm-audit-<backend|frontend>.txt
npm audit --omit=dev --json       > scans/npm-audit-<backend|frontend>-prod.json
```

**D. Kiểm tra cấu hình và phân quyền**

```bash
node docker/scripts/identify-checks.mjs <mode> http://localhost:8080
# Kết quả: scans/<mode>/checks.json, scans/<mode>/permission-matrix.json
```

Script chỉ gửi các yêu cầu HTTP hợp lệ (đăng nhập bằng tài khoản demo của lab, thử đăng nhập sai tối đa 12 lần với `employee9`, đổi mật khẩu thử với `employee10` rồi khôi phục, tải lên tệp thử vào một ticket do script tạo). Cần Node 18+.

**Tệp bổ sung**

| Tệp | Nội dung |
|---|---|
| `<mode>/app-log-tail.jsonl`, `<mode>/nginx-access-tail.txt` | Trích đoạn log JSON của api và log truy cập Nginx sau các bài kiểm tra |
| `<mode>/upload-filenames.txt` | Tên tệp thực tế lưu trong `/app/uploads` (kiểm tra tên ngẫu nhiên) |
| `<mode>/zap.yaml` | Kế hoạch tự động hóa ZAP sinh ra khi chạy (tham khảo) |
| `<mode>/*.log` | Đầu ra console của công cụ |

## Lưu ý về tính so sánh được

- Baseline: dữ liệu còn lại từ các lần kiểm tra trước (volume không xóa); Hardened: volume sạch, seed lại. Số lượng ticket/audit có thể khác nhau nhưng không ảnh hưởng tới các kết luận về cấu hình.
- ZAP API scan ở chế độ hardened có 19 yêu cầu nhận `429` (rate limit hoạt động) mà baseline không có; vì vậy số cảnh báo "Client Error" (Informational) của hai chế độ khác nhau (81 so với 88) và không phản ánh điểm yếu.
