# Báo cáo kiểm thử và chất lượng ITDesk

Ngày kiểm thử: 14/11/2026 (Giai đoạn 1). Môi trường: Docker Desktop trên Windows 10, dựng từ volume trống (`down -v` rồi `up -d --build`) ở cả hai chế độ. Chỉ thực hiện trong lab, dữ liệu giả.

Ánh xạ NIST CSF 1.1: ID.RA-1 (nhận diện lỗ hổng của tài sản), PR.IP-1/PR.IP-12 (cấu hình nền và quản lý lỗ hổng), DE.CM-8 (quét lỗ hổng).

## 1. Dựng hệ thống từ đầu

| Chế độ | Lệnh | Kết quả |
|---|---|---|
| Baseline | `docker compose --env-file backend/.env.baseline up -d --build` | Pass: 3 container healthy sau khoảng 50 giây, tự migrate và seed (14 người dùng, 60 ticket) |
| Hardened | `docker compose --env-file backend/.env.hardened up -d --build` | Pass: như trên; cấu hình thực tế trong container khớp file env |
| Khởi động lại container | `docker compose restart` | Pass: dữ liệu còn nguyên, không nạp lại seed |
| Chuyển chế độ trên cùng volume | `up -d` với file env kia | Pass: dữ liệu giữ nguyên |

### Lỗi phát hiện trong lần rà soát và đã sửa

| # | Lỗi | Nguyên nhân | Xử lý |
|---|---|---|---|
| 1 | `employee1` không có ticket nào sau seed | Công thức chọn người tạo trùng đúng các vị trí ticket mật | Dùng bộ đếm riêng cho ticket thường ([seed.js](../backend/src/db/seed.js)); mỗi nhân viên có 5-7 ticket |
| 2 | Mốc `resolved_at` và audit của ticket mới nằm ở tương lai | Cộng thời gian xử lý vào ngày tạo mà không chặn bởi hiện tại | Hàm `notFuture` giới hạn các mốc thời gian |
| 3 | 36/36 ticket đang xử lý đều quá hạn SLA | Tuổi ticket không gắn với SLA | Tuổi ticket đang xử lý = 0.1x đến 1.3x SLA (còn khoảng 1/4 quá hạn) |
| 4 | Danh mục lệch (15 so với 9) | Ticket mật cùng danh mục | Ticket thường chọn danh mục ít nhất; mỗi danh mục 10 ticket |
| 5 | Đăng nhập từ giao diện bị 429 ngay sau khi chạy kiểm thử tải đăng nhập | Rate limit đăng nhập của hardened (10 lần/phút/IP) hoạt động đúng | Không phải lỗi; ghi chú trong README (chờ 1 phút) |

## 2. Kiểm thử luồng chính qua API (cổng 8080, qua nginx)

Kịch bản tự động chạy trên cả hai chế độ: baseline 61/61 Pass, hardened 62/62 Pass (hardened có thêm bước mở khóa tài khoản).

| Nhóm | Kiểm tra | Baseline | Hardened |
|---|---|---|---|
| Chung | GET /health | Pass | Pass |
| Chung | Không token → 401 | Pass | Pass |
| Chung | Đăng nhập sai → 401, thông báo chung | Pass | Pass |
| Chung | Đăng nhập thiếu trường → 400 | Pass | Pass |
| Chung | Quên mật khẩu trả cùng kết quả cho email tồn tại/không | Pass | Pass |
| Chung | Swagger /api/docs | Pass | Pass |
| Employee | Đăng nhập | Pass | Pass |
| Employee | GET /auth/me | Pass | Pass |
| Employee | Danh sách chỉ ticket của mình | Pass | Pass |
| Employee | GET /categories | Pass | Pass |
| Employee | Tạo ticket | Pass | Pass |
| Employee | Bỏ qua trường lạ (requesterId/status) | Pass | Pass |
| Employee | Xem chi tiết ticket của mình | Pass | Pass |
| Employee | Bình luận công khai | Pass | Pass |
| Employee | Không đặt được bình luận nội bộ (403) | Pass | Pass |
| Employee | Tải lên ảnh PNG | Pass | Pass |
| Employee | Tải xuống tệp đính kèm | Pass | Pass |
| Employee | Từ chối tệp giả mạo (nội dung không phải PNG) | Pass | Pass |
| Employee | Từ chối loại tệp không cho phép | Pass | Pass |
| Employee | Không xem được ticket người khác (404) | Pass | Pass |
| Employee | Không xem được ticket mật của người khác (404) | Pass | Pass |
| Employee | Không đổi được priority (403) | Pass | Pass |
| Employee | /admin/users bị chặn (403) | Pass | Pass |
| Employee | Dashboard | Pass | Pass |
| Employee | Tìm kiếm với ký tự SQL không lỗi 500 | Pass | Pass |
| Employee | Sắp xếp ngoài danh sách → 400 | Pass | Pass |
| Agent | Đăng nhập | Pass | Pass |
| Agent | Danh sách ticket theo phạm vi | Pass | Pass |
| Agent | Thấy ticket mật được giao cho mình | Pass | Pass |
| Agent | Không thấy ticket mật giao cho agent khác (404) | Pass | Pass |
| Agent | Nhận việc + chuyển in_progress | Pass | Pass |
| Agent | Bình luận nội bộ | Pass | Pass |
| Agent | Employee không thấy bình luận nội bộ | Pass | Pass |
| Agent | Agent thấy bình luận nội bộ | Pass | Pass |
| Agent | Chuyển waiting → resolved | Pass | Pass |
| Agent | /agents | Pass | Pass |
| Agent | Dashboard | Pass | Pass |
| Agent | /admin/users bị chặn (403) | Pass | Pass |
| Agent | Không giao cho người khác (403) | Pass | Pass |
| Admin | Đăng nhập | Pass | Pass |
| Admin | Thấy toàn bộ ticket | Pass | Pass |
| Admin | Xem ticket mật (ghi audit) | Pass | Pass |
| Admin | Danh sách người dùng | Pass | Pass |
| Admin | Tạo người dùng | Pass | Pass |
| Admin | Mật khẩu yếu bị từ chối (400) | Pass | Pass |
| Admin | Email trùng → 409 | Pass | Pass |
| Admin | Đổi vai trò | Pass | Pass |
| Admin | Không tự hạ quyền (409) | Pass | Pass |
| Admin | Khóa tài khoản sau nhiều lần sai | Pass | Pass |
| Admin | Vô hiệu hóa tài khoản | Pass | Pass |
| Admin | Phòng ban | Pass | Pass |
| Admin | Tạo danh mục | Pass | Pass |
| Admin | Tạo phòng ban | Pass | Pass |
| Admin | Audit log có dữ liệu | Pass | Pass |
| Admin | Audit ghi các sự kiện vừa làm (role_changed, user_created) | Pass | Pass |
| Admin | Audit ghi xem ticket mật | Pass | Pass |
| Admin | Lọc audit theo action | Pass | Pass |
| Cấu hình | Security headers (baseline) | Pass | Pass |
| Cấu hình | Thông tin lỗi (baseline) | Pass | Pass |
| Cấu hình | Đường dẫn lạ → 404 JSON | Pass | Pass |
| Cấu hình | Rate limit đăng nhập | Pass | Pass |
| Admin | Mở khóa tài khoản | - | Pass |

Ghi chú về các dòng cấu hình (kết quả thực đo):

| Kiểm tra | Baseline | Hardened |
|---|---|---|
| Swagger `/api/docs/` | 200 (mở) | 401 (tắt, không lộ tài liệu) |
| Header bảo mật | Không có HSTS/CSP, có `X-Powered-By: Express` | Có HSTS, CSP; không có `X-Powered-By` |
| 14 lần đăng nhập sai liên tiếp | 401 cả 14 lần (không giới hạn) | 401 mười lần đầu, từ lần 11 trả 429 |
| 5 lần sai mật khẩu rồi nhập đúng | 200 (không khóa; ngưỡng 1000) | 423 `ACCOUNT_LOCKED`; admin mở khóa thì đăng nhập lại được (kiểm tra riêng, sau khi cửa sổ rate limit đã reset) |

Dòng "Thông tin lỗi" trong bảng trên chỉ xác nhận lỗi 400 trả về đúng định dạng; hành vi `VERBOSE_ERRORS` với lỗi 500 được phủ bởi bộ test backend.

## 3. Kiểm thử giao diện theo vai trò (Chrome, hardened)

Duyệt từng trang qua sidebar, kiểm tra tiêu đề, nội dung hiển thị, thông báo lỗi và console.

| Vai trò | Trang / chức năng | Kết quả |
|---|---|---|
| Chung | Trang đăng nhập (bố cục hai cột), thông báo "thử quá nhiều lần" khi bị rate limit | Pass |
| Chung | Trang 404 (`/khong-co`) | Pass |
| Chung | Đổi chủ đề sáng/tối | Pass |
| Employee | Tổng quan (`/`) | Pass |
| Employee | Tạo ticket (`/tickets/new`) | Pass |
| Employee | Ticket của tôi (`/my-tickets`): 8 dòng gồm cả ticket tạo trong lúc kiểm thử | Pass |
| Employee | Chi tiết ticket: có bình luận và tệp đính kèm | Pass |
| Employee | Hồ sơ cá nhân (`/profile`) | Pass |
| Employee | Truy cập `/admin/users` và `/admin/audit-logs` bị chặn, hiện trang 403 | Pass |
| Agent | Tổng quan, Tạo ticket, Ticket của tôi | Pass |
| Agent | Tất cả ticket (`/tickets`): bảng 15 dòng/trang | Pass |
| Agent | Chuyển sang Kanban: đủ 5 cột, 26 thẻ kéo thả được | Pass |
| Agent | Chi tiết ticket có thông tin SLA | Pass |
| Admin | Tổng quan có 3 biểu đồ | Pass |
| Admin | Tất cả ticket (toàn bộ 60+ ticket) | Pass |
| Admin | Người dùng (`/admin/users`) | Pass |
| Admin | Phòng ban & danh mục (`/admin/catalog`) | Pass |
| Admin | Nhật ký kiểm toán (`/admin/audit`, 25 dòng/trang) | Pass |
| Tất cả | Không có lỗi trong console của trình duyệt trong toàn bộ phiên | Pass |

Chưa kiểm thử tự động: kéo thả Kanban bằng chuột thật, tải lên tệp bằng hộp thoại chọn tệp của trình duyệt (phần API tải lên đã Pass), bố cục 375px sau lần seed mới.

## 4. Lint, test, build

| Hạng mục | Lệnh | Kết quả |
|---|---|---|
| ESLint backend | `npm run lint` (trong `backend/`) | 0 lỗi, 0 cảnh báo |
| ESLint frontend | `npm run lint` (trong `frontend/`) | 0 lỗi, 5 cảnh báo `react-refresh/only-export-components` (FileDropzone, PasswordStrength, useAuth, useTheme, main.tsx; chỉ ảnh hưởng hot reload khi phát triển) |
| Kiểm tra kiểu | `npx tsc --noEmit` (frontend) | Không lỗi |
| Test backend | `npm test` | 4 suite, **46/46 Pass** |
| Build frontend | `npm run build` | Thành công (JS chính 411 kB, gzip 122 kB) |

## 5. `npm audit` (ghi nhận để dùng cho chương Identify)

Số liệu ngày 14/11/2026. Chưa nâng cấp thư viện: đây là kết quả đầu vào của đánh giá lỗ hổng (ID.RA-1) và sẽ được xử lý ở giai đoạn Protect (PR.IP-12).

### Back-end

| Phạm vi | Thấp | Trung bình | Cao | Nghiêm trọng | Tổng |
|---|---|---|---|---|---|
| Tất cả (gồm devDependencies) | 6 | 0 | 2 | 1 | 9 |
| Chỉ production (`--omit=dev`) | 0 | 0 | 2 | 1 | 3 |

| Mức | Gói | Mô tả | Chạy ở production? | Hướng xử lý |
|---|---|---|---|---|
| Nghiêm trọng | `tar` <= 7.5.20 (GHSA-34x7-hfp2-rc4v) | Tạo/ghi đè tệp tùy ý qua hardlink | Chỉ lúc cài đặt (kéo theo `@mapbox/node-pre-gyp` của bcrypt), không chạy khi API hoạt động | Nâng `bcrypt` lên bản không phụ thuộc `node-pre-gyp` |
| Cao | `@mapbox/node-pre-gyp` <= 1.0.11 | Phụ thuộc bắc cầu qua bcrypt | Như trên | Như trên |
| Cao | `zod` < 4.6.6 (GHSA-mrhx-c7xc-m3w5) | Có thể cạn bộ nhớ khi kiểm tra tập hợp quá lớn | **Có** (kiểm tra dữ liệu vào) | Nâng lên zod 4.6.7 (thay đổi lớn, cần sửa schema) hoặc giới hạn kích thước body |
| Thấp | `jest` và các gói con, `deepmerge` | Chỉ dùng khi kiểm thử | Không | Nâng jest |

### Front-end

| Phạm vi | Trung bình | Cao | Tổng |
|---|---|---|---|
| Tất cả | 10 | 2 | 12 |
| Chỉ production (`--omit=dev`) | 2 | 1 | 3 |

| Mức | Gói | Mô tả | Chạy ở production? | Hướng xử lý |
|---|---|---|---|---|
| Cao | `zod` < 4.6.6 | Như trên (kiểm tra form phía trình duyệt) | Có, nhưng chạy ở trình duyệt người dùng | Nâng zod 4.6.7 |
| Trung bình | `react-router` / `react-router-dom` <= 7.17.0 (GHSA-wrjc-x8rr-h8h6) | Open redirect qua dấu `\` trong `<Link>`/`useNavigate` | Có | Nâng react-router-dom 7.18.5 |
| Cao | `vite` <= 6.4.3 (GHSA-4w7w-66w2-5vf9) | Path traversal ở dev server (`.map`) | Không (chỉ dev server) | Nâng vite |
| Trung bình | `esbuild` <= 0.24.2 (GHSA-67mh-4wv8-2f99) | Website bất kỳ gửi được yêu cầu tới dev server | Không (chỉ dev server) | Nâng vite |
| Trung bình | `minimatch`, `@typescript-eslint/*` | ReDoS / công cụ lint | Không | Nâng typescript-eslint |

Nhận xét cho báo cáo: ảnh Docker production chỉ cài `npm ci --omit=dev`, nên các lỗ hổng devDependencies không nằm trong ảnh chạy; hai mục cần ưu tiên là `zod` (cả hai phía) và `react-router-dom`.
