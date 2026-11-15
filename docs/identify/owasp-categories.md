# Nhóm điểm yếu cần đánh giá theo OWASP Top 10 (2021) (ID.RA-1, ID.RA-5)

Đây là danh sách nhóm điểm yếu mà Giai đoạn 2 sẽ đánh giá trên ITDesk. Mỗi nhóm ghi: có áp dụng không, khu vực liên quan, và cách đánh giá. Kết quả đánh giá (lỗ hổng cụ thể, khả năng xảy ra, tác động, mức ưu tiên) sẽ ghi vào bảng đánh giá rủi ro riêng.

**Phạm vi và quy tắc:** chỉ kiểm thử `http://localhost:8080` và các container của dự án (mã tài sản theo [asset-inventory.md](asset-inventory.md)). Chạy cả hai chế độ `baseline` và `hardened` để so sánh. Trước khi quét: tắt container ngoài dự án `itdesk-pg` (cổng 5432) để kết quả chỉ phản ánh ITDesk. Chỉ dùng dữ liệu giả; ghi lại bằng chứng (ảnh chụp, request/response) và mô tả ở mức loại lỗ hổng, ảnh hưởng, cách phát hiện, cách vá.

Công cụ dùng chung:

| Công cụ | Dùng cho |
|---|---|
| Nmap | Dịch vụ và cổng mở trên máy lab (`localhost`) |
| OWASP ZAP | Quét thụ động và chủ động ứng dụng web qua cổng 8080, có đăng nhập theo từng vai trò |
| `npm audit` | Lỗ hổng đã biết trong thư viện back-end và front-end |
| Trivy (`trivy image`) | Lỗ hổng gói hệ điều hành trong ảnh `itdesk-api:lab`, `itdesk-web:lab`, `postgres:16` |
| curl / trình duyệt (DevTools) | Kiểm thử thủ công theo kịch bản, đổi token giữa các vai trò |
| Đọc mã nguồn | Đối chiếu nguyên nhân của từng phát hiện |

## Tóm tắt

| Mã | Nhóm OWASP 2021 | Áp dụng | Ưu tiên đánh giá | Có trong 5-7 điểm demo |
|---|---|---|---|---|
| A01 | Broken Access Control | Có | Cao | Có |
| A02 | Cryptographic Failures | Có | Cao | Có thể |
| A03 | Injection (gồm XSS) | Có | Cao | Có |
| A04 | Insecure Design | Có | Trung bình | Không (mô tả) |
| A05 | Security Misconfiguration | Có | Cao | Có |
| A06 | Vulnerable and Outdated Components | Có | Cao | Có |
| A07 | Identification and Authentication Failures | Có | Cao | Có |
| A08 | Software and Data Integrity Failures | Có (một phần) | Trung bình | Có (upload) |
| A09 | Security Logging and Monitoring Failures | Có | Trung bình | Không (thuộc Detect) |
| A10 | Server-Side Request Forgery | Hạn chế | Thấp | Không |

## A01: Broken Access Control (kiểm soát truy cập)

**Áp dụng:** Có. Đây là rủi ro lớn nhất vì ITDesk có 3 vai trò và ticket mật.

**Khu vực liên quan:**
- Phạm vi ticket theo vai trò: `GET /api/tickets`, `GET/PATCH /api/tickets/:id`, `GET/POST /api/tickets/:id/comments`, `POST /api/tickets/:id/attachments`, `GET /api/attachments/:id/download`, `GET /api/dashboard/summary`.
- Ticket mật (`isConfidential`) và bình luận nội bộ (`isInternal`).
- Trang và API quản trị: `/api/admin/*`, các trang `/admin/users`, `/admin/catalog`, `/admin/audit`.
- Quy tắc nghiệp vụ trong `PATCH /api/tickets/:id`: employee không được đổi ưu tiên/người được giao; agent không được giao cho người khác.
- Gán thuộc tính hàng loạt: `POST /api/tickets` với `requesterId`, `status`; `PATCH /api/admin/users/:id` với `role`.
- CORS (`CORS_ORIGINS`): baseline đặt `*`, API phản hồi lại mọi origin.

**Cách đánh giá:**
- Ma trận thủ công: với mỗi endpoint trên, gọi bằng token của employee, agent, admin và không token; so với ma trận quyền trong [api-contract.md](../api-contract.md).
- IDOR: dùng `id` ticket/tệp đính kèm của người khác (lấy từ tài khoản admin) với token employee/agent; kiểm tra ticket mật giao cho agent khác.
- Thử leo thang quyền: employee gửi `isInternal: true`, đổi `priority`, gọi `/api/admin/users`; admin tự hạ quyền.
- Truy cập trực tiếp URL trang quản trị bằng tài khoản employee (giao diện chỉ là lớp ngoài, kiểm tra API là chính).
- ZAP: quét có đăng nhập với hai ngữ cảnh người dùng để phát hiện truy cập ngoài phạm vi.
- CORS: gửi request có header `Origin` lạ và xem `Access-Control-Allow-Origin` ở hai chế độ.

## A02: Cryptographic Failures (mã hóa)

**Áp dụng:** Có.

**Khu vực liên quan:**
- Truyền tải: cổng 8080 chỉ HTTP (A-38), kết nối api → db không SSL (A-40); mật khẩu và JWT đi dạng rõ trên mạng LAN.
- JWT HS256: độ mạnh `JWT_SECRET` (file hardened còn giá trị giữ chỗ), thời hạn token (baseline 30 ngày).
- Lưu mật khẩu: bcrypt (số vòng `BCRYPT_ROUNDS`).
- Token đặt lại mật khẩu: lưu băm SHA-256 nhưng liên kết gốc ghi vào log `mail_mock`.
- Bí mật trong biến môi trường container (đọc được bằng `docker inspect`).

**Cách đánh giá:**
- Nmap/curl: xác nhận chỉ có HTTP, không có chuyển hướng HTTPS; kiểm tra header HSTS ở hai chế độ.
- Giải mã phần payload JWT (không cần khóa) để xem thuật toán, thời hạn, dữ liệu chứa trong token.
- Đọc mã nguồn và cấu hình: độ dài/độ ngẫu nhiên của secret, số vòng bcrypt, nơi token đặt lại mật khẩu xuất hiện trong log.
- Đối chiếu `docker inspect` của container api: liệt kê biến nào là bí mật (không chép giá trị vào báo cáo).

## A03: Injection (SQL injection, XSS)

**Áp dụng:** Có. Ứng dụng nhận nhiều dữ liệu văn bản và hiển thị Markdown.

**Khu vực liên quan:**
- SQL: tìm kiếm và lọc `GET /api/tickets?q=&status=&priority=&sort=`, `GET /api/admin/users?q=`, lọc audit log `?action=&from=&to=`.
- XSS lưu trữ: tiêu đề và mô tả ticket (Markdown, hiển thị bằng react-markdown + rehype-sanitize), bình luận, họ tên người dùng, tên tệp đính kèm, tên danh mục/phòng ban.
- Header ghi vào log (user agent) và hiển thị ở trang Nhật ký kiểm toán.

**Cách đánh giá:**
- Thủ công: gửi ký tự đặc biệt SQL vào các tham số trên, quan sát mã trả về (500 hay 200/400) và thông báo lỗi ở hai chế độ; thử tham số `sort` ngoài danh sách cho phép.
- Đọc mã: tìm câu truy vấn ghép chuỗi (`grep` theo `query(` và dấu nối chuỗi) để xác nhận tham số hóa và danh sách trắng cột sắp xếp.
- XSS: tạo ticket/bình luận/họ tên chứa thẻ HTML và Markdown liên kết `javascript:`, xem cách hiển thị ở trang chi tiết, danh sách, Kanban, audit log; kiểm tra CSP ở hardened.
- ZAP: quét chủ động với các rule SQL injection và XSS trên endpoint đã đăng nhập.

## A04: Insecure Design (thiết kế thiếu an toàn)

**Áp dụng:** Có, mức thiết kế nghiệp vụ.

**Khu vực liên quan:**
- Luồng quên mật khẩu (`/api/auth/forgot-password`, `/reset-password`): có lộ email tồn tại hay không, thời hạn và số lần dùng token.
- Luồng chuyển trạng thái ticket (open → in_progress → waiting → resolved → closed) và quyền mở lại.
- Giới hạn tài nguyên: tối đa 5 tệp/ticket, kích thước body JSON 100 kB, kích thước upload, `pageSize` tối đa 100.
- Mật khẩu demo dùng chung cho mọi tài khoản seed.

**Cách đánh giá:**
- Đi qua từng luồng theo sơ đồ trạng thái, thử bỏ bước hoặc chuyển ngược.
- So sánh phản hồi của `forgot-password` cho email có và không tồn tại (nội dung, mã trả về, thời gian phản hồi).
- Rà soát tài liệu [api-contract.md](../api-contract.md) theo kiểu mô hình hóa mối đe dọa (STRIDE) cho các luồng xác thực và ticket mật.

## A05: Security Misconfiguration (cấu hình sai)

**Áp dụng:** Có. Đây là khác biệt chính giữa baseline và hardened.

**Khu vực liên quan:**
- Biến môi trường: `VERBOSE_ERRORS`, `ENABLE_SWAGGER`, `SECURITY_HEADERS`, `CORS_ORIGINS`, `NODE_ENV`.
- Header: `X-Powered-By: Express` ở baseline, thiếu CSP/HSTS; header của nginx với tài nguyên tĩnh.
- Swagger `/api/docs` mở ở baseline.
- PostgreSQL: role `itdesk` là superuser (A-50); `listen_addresses='*'`.
- Hạ tầng: container `itdesk-pg` ngoài dự án mở `0.0.0.0:5432`; cổng 8080 bind mọi giao diện; root filesystem container ghi được; container `web` đang chạy ảnh khác với tag hiện tại.

**Cách đánh giá:**
- Nmap: quét cổng `localhost` (toàn bộ cổng TCP) và nhận diện dịch vụ, so với bảng cổng của bản kiểm kê.
- curl/ZAP: thu header phản hồi của `/`, `/api/health`, `/api/tickets` ở hai chế độ; ZAP passive scan báo thiếu header.
- Gây lỗi có chủ đích (tham số sai, id sai định dạng) và so nội dung lỗi ở hai chế độ.
- Truy vấn `pg_roles` để xác nhận quyền của role ứng dụng; `docker inspect` để kiểm tra user, capability, readonly của từng container.

## A06: Vulnerable and Outdated Components (thành phần có lỗ hổng)

**Áp dụng:** Có. Đã có kết quả `npm audit` ban đầu ngày 14/11 ([quality-report.md](../quality-report.md) mục 5).

**Khu vực liên quan:**
- Back-end: `zod` 3.25.76 (mức cao, chạy ở production), `bcrypt` 5.1.1 kéo theo `@mapbox/node-pre-gyp` và `tar` (mức nghiêm trọng, chỉ lúc cài), jest (dev).
- Front-end: `zod`, `react-router-dom` 6.30.6 (open redirect), `vite` 5.4.21 và `esbuild` (chỉ dev server).
- Ảnh nền: `node:20-bookworm-slim`, `nginx-unprivileged:1.27-alpine` (Alpine 3.21), `postgres:16` (Debian 13).

**Cách đánh giá:**
- Chạy lại `npm audit` và `npm audit --omit=dev` cho cả hai thư mục, tách lỗ hổng chạy ở production và chỉ ở môi trường phát triển.
- `npm outdated` để ghi khoảng cách phiên bản.
- Trivy quét 3 ảnh, ghi số lỗ hổng theo mức độ.
- Với mỗi lỗ hổng mức cao trở lên: xác định đoạn mã có thật sự dùng tới chức năng bị ảnh hưởng hay không (khả năng khai thác thực tế).

## A07: Identification and Authentication Failures (xác thực)

**Áp dụng:** Có.

**Khu vực liên quan:**
- `POST /api/auth/login`: thông báo lỗi, rate limit (`AUTH_RATE_LIMIT_MAX`), khóa tài khoản (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCK_MINUTES`).
- Chính sách mật khẩu khi tạo người dùng, đổi và đặt lại mật khẩu (baseline tối thiểu 6 ký tự, không yêu cầu độ phức tạp).
- Phiên: thời hạn JWT, không có cơ chế thu hồi token khi đăng xuất, token lưu `sessionStorage`; vô hiệu hóa tài khoản có làm token cũ mất hiệu lực không.
- Mật khẩu demo dùng chung cho mọi tài khoản seed.

**Cách đánh giá:**
- Thủ công ở hai chế độ: đăng nhập sai liên tiếp từ cùng một IP, đếm số lần đến khi bị 429 hoặc tài khoản bị khóa (423); thử nhiều tài khoản khác nhau từ một IP.
- Kiểm tra thông báo lỗi đăng nhập có phân biệt "email không tồn tại" và "sai mật khẩu" không.
- Đăng xuất rồi dùng lại token cũ; vô hiệu hóa tài khoản rồi dùng token còn hạn.
- Tạo người dùng với mật khẩu yếu ở hai chế độ.
- Không dùng danh sách mật khẩu lớn; chỉ thử vài mật khẩu mẫu để chứng minh có/không có giới hạn.

## A08: Software and Data Integrity Failures (toàn vẹn phần mềm và dữ liệu)

**Áp dụng:** Có một phần.

**Khu vực liên quan:**
- Upload tệp `POST /api/tickets/:id/attachments`: kiểm tra magic bytes so với MIME khai báo, danh sách loại cho phép, tên lưu ngẫu nhiên, header `Content-Disposition` khi tải về.
- Chuỗi cung ứng: `package-lock.json`, ảnh nền dùng tag (`postgres:16`, `1.27-alpine`) chứ không ghim digest.
- Không có cơ chế deserialization đối tượng hay cập nhật tự động.

**Cách đánh giá:**
- Thủ công: tải lên tệp có đuôi/MIME giả (văn bản đổi tên thành `.png`), tệp HTML/SVG, tệp vượt dung lượng, tệp thứ 6; tải về và kiểm tra `Content-Type`, `Content-Disposition`, `X-Content-Type-Options`.
- Kiểm tra trình duyệt có hiển thị trực tiếp tệp tải về hay buộc lưu tệp.
- Đọc Dockerfile và `docker-compose.yml`: ghi lại ảnh nào không ghim phiên bản/digest.

## A09: Security Logging and Monitoring Failures (ghi log và giám sát)

**Áp dụng:** Có. Đánh giá hiện trạng làm đầu vào cho giai đoạn Detect.

**Khu vực liên quan:**
- Bảng `audit_logs` và `app.log` (A-44): danh sách sự kiện ghi lại (đăng nhập sai, khóa tài khoản, đổi vai trò, xem ticket mật, truy cập bị cấm, tải tệp).
- Dữ liệu nhạy cảm trong log (token đặt lại mật khẩu ở sự kiện `mail_mock`).
- Chưa có cảnh báo, chưa xoay vòng log, log nằm cùng máy với ứng dụng.

**Cách đánh giá:**
- Thực hiện từng hành vi đáng ngờ trong các nhóm A01, A07 rồi kiểm tra có bản ghi tương ứng trong `audit_logs` và `app.log` không, có đủ thời gian, IP, người thực hiện, `request_id`.
- Kiểm tra IP ghi trong log là IP máy khách thật (qua nginx, `TRUST_PROXY`).
- Rà soát log tìm dữ liệu không nên ghi (token, mật khẩu, nội dung ticket mật).

## A10: Server-Side Request Forgery (SSRF)

**Áp dụng:** Hạn chế. Không có chức năng nào cho người dùng nhập URL để máy chủ tải về (không có webhook, không tải ảnh từ URL). `FRONTEND_URL` chỉ dùng để tạo liên kết đặt lại mật khẩu, lấy từ cấu hình.

**Khu vực liên quan:** Không có endpoint nhận URL. Nếu sau này thêm webhook (mục "nếu còn thời gian" trong kế hoạch) thì phải đánh giá lại.

**Cách đánh giá:**
- Đọc mã nguồn để xác nhận back-end không gọi HTTP ra ngoài theo dữ liệu người dùng (tìm `fetch`, `http.request`, `axios`).
- Ghi kết luận "không áp dụng ở phiên bản hiện tại" kèm bằng chứng.

## Đề xuất 5-7 điểm yếu tiêu biểu cho demo

Theo `CLAUDE.md` mục 7, chọn các nhóm có khác biệt rõ giữa baseline và hardened hoặc có minh chứng trực quan:

1. **A05** cấu hình sai: Swagger mở, lỗi chi tiết, thiếu header bảo mật ở baseline.
2. **A07** xác thực: không giới hạn đăng nhập sai và không khóa tài khoản ở baseline.
3. **A01** kiểm soát truy cập: thử truy cập ticket mật và API quản trị bằng tài khoản thấp quyền.
4. **A03** injection/XSS: thử ký tự SQL trong tìm kiếm, nội dung HTML trong ticket.
5. **A08** upload: tệp giả mạo loại.
6. **A06** thành phần lỗi thời: kết quả `npm audit`/Trivy.
7. **A02** mã hóa: HTTP không TLS, JWT 30 ngày ở baseline.

Lưu ý: ở phiên bản hiện tại, baseline và hardened dùng **cùng mã nguồn**, chỉ khác cấu hình. Vì vậy các nhóm A01, A03, A08 có thể cho kết quả "đã được bảo vệ" ở cả hai chế độ; nếu cần minh họa trước/sau cho các nhóm này thì phải có quyết định riêng của nhóm (xem phần giả định trong tóm tắt).
