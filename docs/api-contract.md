# ITDesk — API Contract (REST/JSON)

Hợp đồng giữa front-end và back-end (đã đồng bộ với lược đồ DB trong `backend/migrations`). Mọi dữ liệu trong ví dụ là **dữ liệu giả**.

## 1. Quy ước chung

| Mục | Quy ước |
|---|---|
| Tiền tố | `/api` |
| Định dạng | JSON (`Content-Type: application/json`), riêng upload dùng `multipart/form-data` |
| Xác thực | Header `Authorization: Bearer <JWT>`. Mọi endpoint cần JWT, **trừ** `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /health` |
| Vai trò | `employee` (nhân viên), `agent` (kỹ thuật viên), `admin` |
| Định danh | `id` của **ticket là UUID** (chuỗi); `id` của user, phòng ban, danh mục, comment, attachment là số nguyên. Mã hiển thị của ticket là `code` (`TCK-0101`) |
| Thời gian | ISO 8601 UTC, ví dụ `2026-11-15T08:30:00.000Z` |
| Tên trường | camelCase trong JSON |
| Phân trang | `?page=1&pageSize=20` (mặc định 1 và 20, `pageSize` tối đa 100) |

**Phản hồi danh sách:**
```json
{ "data": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 57 } }
```

**Phản hồi một đối tượng:** `{ "data": { ... } }`

**Phản hồi lỗi:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu không hợp lệ.",
    "details": [ { "field": "title", "message": "Tiêu đề tối thiểu 5 ký tự." } ],
    "requestId": "3b95439f-3649-49e5-b72b-9da5ab5f7937"
  }
}
```
`details` là mảng, có thể rỗng. `requestId` (thêm ở GĐ3b) trùng header `X-Request-ID` và trường `request_id` trong log, dùng để đối chiếu mà không lộ chi tiết nội bộ. Thông báo lỗi không chứa stack trace hay chi tiết nội bộ (SQL, đường dẫn).

### 1.1 Mã lỗi chung

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body/query sai định dạng hoặc thiếu trường |
| 401 | `UNAUTHENTICATED` | Thiếu, sai, hoặc hết hạn JWT; sai thông tin đăng nhập |
| 403 | `FORBIDDEN` | Đã đăng nhập nhưng không đủ quyền |
| 404 | `NOT_FOUND` | Không tồn tại **hoặc** không có quyền xem (tránh lộ sự tồn tại của ticket) |
| 409 | `CONFLICT` | Trùng dữ liệu (email, tên), chuyển trạng thái không hợp lệ |
| 413 | `PAYLOAD_TOO_LARGE` | File vượt giới hạn |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Loại file không được phép |
| 423 | `ACCOUNT_LOCKED` | Tài khoản bị khóa do đăng nhập sai nhiều lần |
| 429 | `RATE_LIMITED` | Vượt giới hạn tần suất (kèm header `Retry-After`) |
| 500 | `INTERNAL_ERROR` | Lỗi máy chủ (thông báo chung, chi tiết chỉ ghi vào log) |

Mọi endpoint (trừ `/health`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`) đều có thể trả `401`, `429`, `500`; bảng dưới chỉ liệt kê mã lỗi **đặc thù**.

### 1.2 Enum

| Trường | Giá trị |
|---|---|
| `status` | `open`, `in_progress`, `waiting`, `resolved`, `closed` |
| `priority` | `low`, `medium`, `high`, `urgent` |
| `role` | `employee`, `agent`, `admin` |

**SLA** (hạn xử lý tính từ lúc tạo, lưu vào `dueAt`): `urgent` 4 giờ, `high` 8 giờ, `medium` 24 giờ, `low` 72 giờ. Đổi `priority` thì tính lại `dueAt`.

**Chuyển trạng thái hợp lệ:**
`open → in_progress`, `in_progress → waiting | resolved`, `waiting → in_progress | resolved`, `resolved → closed | in_progress` (mở lại), `open → closed` (hủy/đóng sớm); `closed` là trạng thái cuối. Chuyển sai trả `409 CONFLICT`.

### 1.3 Giới hạn bảo mật

- Đăng nhập sai 5 lần liên tiếp: khóa tài khoản 15 phút (`423`), admin có thể mở khóa sớm.
- Rate limit: `/auth/*` 10 yêu cầu/phút/IP; các API còn lại 120 yêu cầu/phút/IP.
- Upload: tối đa 5 MB/file, 5 file/ticket; cho phép `png, jpg, pdf, txt, log`; kiểm tra MIME và đuôi file; tên lưu trên đĩa là UUID, không dùng tên gốc.
- Mật khẩu: tối thiểu 10 ký tự, gồm chữ hoa, chữ thường và số.
- JWT: HS256, hạn 1 giờ, payload gồm `sub` (userId), `role`, `iat`, `exp`.

---

## 2. Ma trận quyền

Ký hiệu: ✔ được · ✘ không · ◐ có điều kiện (xem ghi chú).

| Endpoint | Chưa đăng nhập | employee | agent | admin |
|---|:-:|:-:|:-:|:-:|
| `GET /health` | ✔ | ✔ | ✔ | ✔ |
| `POST /auth/login` | ✔ | ✔ | ✔ | ✔ |
| `POST /auth/forgot-password` | ✔ | ✔ | ✔ | ✔ |
| `POST /auth/reset-password` | ✔ (có token) | ✔ | ✔ | ✔ |
| `GET /auth/me` | ✘ | ✔ | ✔ | ✔ |
| `POST /auth/change-password` | ✘ | ✔ | ✔ | ✔ |
| `GET /categories` | ✘ | ✔ | ✔ | ✔ |
| `GET /agents` | ✘ | ✘ | ✔ | ✔ |
| `GET /tickets` | ✘ | ◐ A | ◐ B | ✔ |
| `POST /tickets` | ✘ | ✔ | ✔ | ✔ |
| `GET /tickets/:id` | ✘ | ◐ A | ◐ B | ✔ |
| `PATCH /tickets/:id` | ✘ | ◐ C | ◐ D | ✔ |
| `GET /tickets/:id/comments` | ✘ | ◐ A, E | ◐ B | ✔ |
| `POST /tickets/:id/comments` | ✘ | ◐ A, E | ◐ B | ✔ |
| `POST /tickets/:id/attachments` | ✘ | ◐ A | ◐ B | ✔ |
| `GET /attachments/:id/download` | ✘ | ◐ A | ◐ B | ✔ |
| `GET /dashboard/summary` | ✘ | ◐ A | ◐ B | ✔ |
| `GET/POST /admin/users` | ✘ | ✘ | ✘ | ✔ |
| `PATCH /admin/users/:id` | ✘ | ✘ | ✘ | ✔ |
| `POST /admin/users/:id/unlock` | ✘ | ✘ | ✘ | ✔ |
| `GET/POST /admin/departments` | ✘ | ✘ | ✘ | ✔ |
| `GET/POST /admin/categories` | ✘ | ✘ | ✘ | ✔ |
| `GET /admin/audit-logs` | ✘ | ✘ | ✘ | ✔ |

**Ghi chú điều kiện**

- **A (employee, phạm vi ticket):** chỉ ticket có `requesterId` = chính mình. Ticket của người khác trả `404`.
- **B (agent, phạm vi ticket):** ticket có `departmentId` = phòng ban của agent, **hoặc** ticket chưa phân công (`assigneeId = null`), **hoặc** ticket được giao cho chính agent đó. Ngoại lệ bên dưới.
- **Ngoại lệ `is_confidential = true`:** chỉ **người tạo**, **kỹ thuật viên được giao** (`assigneeId`) và **admin** được xem/ thao tác. Agent khác (kể cả cùng phòng ban hoặc ticket chưa giao) không thấy ticket mật; ticket mật **không xuất hiện** trong danh sách, dashboard, kết quả tìm kiếm của họ. Ticket mật chưa giao thì chỉ người tạo và admin thấy, admin phải giao cho agent thì agent mới thấy.
- **C (employee, PATCH):** chỉ trên ticket của mình và chỉ được đổi `status` sang `closed` (đóng ticket) hoặc từ `resolved` về `in_progress` (yêu cầu mở lại). Không được đổi `priority`, `assigneeId`, `categoryId`.
- **D (agent, PATCH):** trên ticket trong phạm vi B. Được đổi `status`, `priority`, `categoryId`. Đổi `assigneeId` chỉ được **nhận việc** (đặt thành chính mình khi ticket đang chưa giao) hoặc **trả lại** (đặt `null` khi mình đang là người được giao). Giao cho người khác chỉ admin làm được.
- **E (employee, comment):** không thấy và không tạo được comment `isInternal = true`.
- Mọi thao tác ghi (tạo, sửa, đổi quyền, đăng nhập, tải file ticket mật, đổi vai trò, mở khóa) được ghi vào `audit_logs`.

---

## 3. Đối tượng dữ liệu

**User**
```json
{
  "id": 7, "email": "an.nguyen@itdesk.test", "fullName": "Nguyễn Văn An",
  "role": "employee", "isActive": true, "isLocked": false,
  "department": { "id": 2, "name": "Kế toán" },
  "createdAt": "2026-11-15T01:00:00.000Z"
}
```

**Ticket**
```json
{
  "id": "3f2b8a1e-5c4d-4e7a-9b60-1d2e3f4a5b6c", "code": "TCK-0101",
  "title": "Không in được máy in tầng 2",
  "description": "Máy in báo lỗi kẹt giấy nhưng đã kiểm tra.",
  "status": "open", "priority": "medium", "isConfidential": false,
  "category": { "id": 3, "name": "Thiết bị ngoại vi" },
  "department": { "id": 2, "name": "Kế toán" },
  "requester": { "id": 7, "fullName": "Nguyễn Văn An" },
  "assignee": null,
  "dueAt": "2026-11-16T08:30:00.000Z",
  "isOverdue": false,
  "attachmentCount": 0, "commentCount": 0,
  "createdAt": "2026-11-15T08:30:00.000Z",
  "updatedAt": "2026-11-15T08:30:00.000Z"
}
```
`department` của ticket là phòng ban của người tạo tại thời điểm tạo.

**Comment**
```json
{
  "id": 55, "ticketId": 101, "body": "Đã kiểm tra, cần thay trục kéo giấy.",
  "isInternal": true,
  "author": { "id": 3, "fullName": "Trần Thị Bình", "role": "agent" },
  "createdAt": "2026-11-15T09:10:00.000Z"
}
```

**Attachment**
```json
{
  "id": 12, "ticketId": 101, "fileName": "anh-loi.png",
  "mimeType": "image/png", "size": 183204,
  "uploadedBy": { "id": 7, "fullName": "Nguyễn Văn An" },
  "createdAt": "2026-11-15T08:35:00.000Z"
}
```

---

## 4. Health

### GET /api/health
- **Quyền:** công khai.
- **Response 200:**
```json
{ "data": { "status": "ok", "db": "up", "uptime": 1234.5 } }
```
- **Lỗi:** `503 INTERNAL_ERROR` nếu không kết nối được DB (`"db": "down"`).

---

## 5. Auth

### POST /api/auth/login
- **Quyền:** công khai. Rate limit riêng.
- **Body:**
```json
{ "email": "an.nguyen@itdesk.test", "password": "Matkhau#12345" }
```
- **Response 200:**
```json
{
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expiresIn": 3600,
    "user": { "id": 7, "email": "an.nguyen@itdesk.test", "fullName": "Nguyễn Văn An", "role": "employee",
              "isActive": true, "isLocked": false, "department": { "id": 2, "name": "Kế toán" },
              "createdAt": "2026-11-15T01:00:00.000Z" }
  }
}
```
- **Lỗi:** `400 VALIDATION_ERROR`; `401 UNAUTHENTICATED` ("Email hoặc mật khẩu không đúng." — dùng chung cho sai email, sai mật khẩu, tài khoản vô hiệu hóa để không lộ thông tin); `423 ACCOUNT_LOCKED`; `429 RATE_LIMITED`.

### GET /api/auth/me
- **Quyền:** mọi vai trò đã đăng nhập.
- **Response 200:** `{ "data": <User> }`
- **Lỗi:** `401` (token không hợp lệ, hoặc tài khoản đã bị vô hiệu hóa/khóa sau khi cấp token).

### POST /api/auth/change-password
- **Quyền:** mọi vai trò đã đăng nhập (đổi mật khẩu của chính mình).
- **Body:**
```json
{ "currentPassword": "Matkhau#12345", "newPassword": "MatkhauMoi#67890" }
```
- **Response 200:** `{ "data": { "message": "Đổi mật khẩu thành công." } }`
- **Lỗi:** `400 VALIDATION_ERROR` (mật khẩu mới yếu, trùng mật khẩu cũ); `401 UNAUTHENTICATED` (`currentPassword` sai: message "Mật khẩu hiện tại không đúng.").

### POST /api/auth/forgot-password
- **Quyền:** công khai. Rate limit riêng.
- **Body:** `{ "email": "an.nguyen@itdesk.test" }`
- **Hành vi:** nếu email tồn tại, tạo token ngẫu nhiên (32 byte, lưu **băm SHA-256**, hạn **30 phút**, dùng một lần) và **ghi vào log** dòng như `[MAIL-MOCK] to=an.nguyen@itdesk.test reset_link=http://localhost:5173/reset-password?token=...`. Không gửi email thật.
- **Response 200** (luôn giống nhau dù email có tồn tại hay không, để không lộ tài khoản):
```json
{ "data": { "message": "Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi." } }
```
- **Lỗi:** `400 VALIDATION_ERROR`; `429 RATE_LIMITED`.

### POST /api/auth/reset-password
- **Quyền:** công khai, yêu cầu token hợp lệ.
- **Body:**
```json
{ "token": "9f2c...e1", "newPassword": "MatkhauMoi#67890" }
```
- **Response 200:** `{ "data": { "message": "Đặt lại mật khẩu thành công. Vui lòng đăng nhập." } }`
- **Hành vi phụ:** vô hiệu hóa token, mở khóa tài khoản nếu đang khóa do đăng nhập sai.
- **Lỗi:** `400 VALIDATION_ERROR` (mật khẩu yếu); `400 INVALID_TOKEN` ("Liên kết không hợp lệ hoặc đã hết hạn.", dùng chung cho sai/hết hạn/đã dùng); `429 RATE_LIMITED`.

---

## 6. Dữ liệu tra cứu

Hai endpoint này bổ sung ngoài danh sách yêu cầu ban đầu, vì form tạo ticket và hộp chọn người xử lý cần dữ liệu.

### GET /api/categories
- **Quyền:** mọi vai trò đã đăng nhập.
- **Response 200:**
```json
{ "data": [ { "id": 1, "name": "Phần mềm" }, { "id": 3, "name": "Thiết bị ngoại vi" } ] }
```
Chỉ trả danh mục `isActive = true`.

### GET /api/agents
- **Quyền:** `agent`, `admin`.
- **Query:** `departmentId` (tùy chọn).
- **Response 200:**
```json
{ "data": [ { "id": 3, "fullName": "Trần Thị Bình", "department": { "id": 1, "name": "IT" } } ] }
```
Chỉ trả agent đang hoạt động, không lộ email.
- **Lỗi:** `403 FORBIDDEN` (employee).

---

## 7. Tickets

### GET /api/tickets
- **Quyền:** mọi vai trò đã đăng nhập; phạm vi kết quả theo ma trận (A/B), admin thấy tất cả.
- **Query:**

| Tham số | Kiểu | Mô tả |
|---|---|---|
| `status` | enum | Lọc theo trạng thái |
| `priority` | enum | Lọc theo ưu tiên |
| `categoryId` | số | Lọc theo danh mục |
| `assigneeId` | số hoặc `none` | Lọc theo người xử lý; `none` = chưa giao |
| `mine` | `true` | `requesterId` = mình (với agent/admin: ticket tôi tạo) |
| `q` | chuỗi (≤100 ký tự) | Tìm theo tiêu đề hoặc mô tả, không phân biệt hoa thường |
| `sort` | `createdAt` \| `priority` \| `updatedAt` | Mặc định `createdAt` |
| `order` | `asc` \| `desc` | Mặc định `desc` |
| `page`, `pageSize` | số | Phân trang |

`sort=priority` sắp theo mức độ (`urgent` > `high` > `medium` > `low`), không theo bảng chữ cái.

- **Request ví dụ:** `GET /api/tickets?status=open&priority=high&q=máy in&sort=priority&order=desc&page=1&pageSize=20`
- **Response 200:**
```json
{
  "data": [ { "id": "3f2b8a1e-5c4d-4e7a-9b60-1d2e3f4a5b6c", "code": "TCK-0101", "title": "Không in được máy in tầng 2", "status": "open",
              "priority": "high", "isConfidential": false, "category": { "id": 3, "name": "Thiết bị ngoại vi" },
              "department": { "id": 2, "name": "Kế toán" }, "requester": { "id": 7, "fullName": "Nguyễn Văn An" },
              "assignee": null, "dueAt": "2026-11-15T16:30:00.000Z", "isOverdue": false,
              "attachmentCount": 1, "commentCount": 2,
              "createdAt": "2026-11-15T08:30:00.000Z", "updatedAt": "2026-11-15T09:10:00.000Z" } ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```
Danh sách không trả trường `description`.
- **Lỗi:** `400 VALIDATION_ERROR` (giá trị lọc/sắp xếp ngoài danh sách cho phép, `pageSize` > 100).

### POST /api/tickets
- **Quyền:** mọi vai trò đã đăng nhập.
- **Body:**
```json
{
  "title": "Không in được máy in tầng 2",
  "description": "Máy in báo lỗi kẹt giấy nhưng đã kiểm tra.",
  "priority": "medium",
  "categoryId": 3,
  "isConfidential": false
}
```
`title` 5–150 ký tự, `description` 10–5000 ký tự. `priority` mặc định `medium`. `status` luôn là `open`, `requesterId` và `departmentId` lấy từ token/hồ sơ, **không** nhận từ body. Trường lạ trong body bị loại bỏ.
- **Response 201:** `{ "data": <Ticket> }` + header `Location: /api/tickets/101`
- **Lỗi:** `400 VALIDATION_ERROR`; `400 INVALID_CATEGORY` (danh mục không tồn tại hoặc đã tắt).

### GET /api/tickets/:id
- **Quyền:** theo phạm vi A/B/admin (gồm ngoại lệ ticket mật).
- **Response 200:** `{ "data": <Ticket kèm "description" và "attachments": [<Attachment>]> }` (danh sách tệp đính kèm chỉ có ở endpoint này)
- **Lỗi:** `400 VALIDATION_ERROR` (`id` không phải UUID); `404 NOT_FOUND` (không tồn tại hoặc ngoài phạm vi).

### PATCH /api/tickets/:id
- **Quyền:** theo ghi chú C (employee), D (agent), admin toàn quyền.
- **Body** (một hoặc nhiều trường, tối thiểu một trường):
```json
{ "status": "in_progress", "priority": "high", "assigneeId": 3, "categoryId": 3 }
```
`assigneeId` phải là user có vai trò `agent` hoặc `admin` đang hoạt động; `null` để bỏ giao.
- **Response 200:** `{ "data": <Ticket> }`
- **Lỗi:** `400 VALIDATION_ERROR` (body rỗng, giá trị sai); `400 INVALID_ASSIGNEE`; `403 FORBIDDEN` (trường hoặc giá trị ngoài quyền, ví dụ employee đổi `priority`, agent giao cho người khác); `404 NOT_FOUND`; `409 CONFLICT` (chuyển trạng thái không hợp lệ, hoặc sửa ticket đã `closed`).

### GET /api/tickets/:id/comments
- **Quyền:** người có quyền xem ticket. Employee chỉ nhận comment `isInternal = false`; agent/admin nhận cả hai loại.
- **Query:** `page`, `pageSize` (mặc định 50); sắp theo `createdAt` tăng dần.
- **Response 200:**
```json
{
  "data": [
    { "id": 54, "ticketId": 101, "body": "Em đã thử khởi động lại.", "isInternal": false,
      "author": { "id": 7, "fullName": "Nguyễn Văn An", "role": "employee" }, "createdAt": "2026-11-15T08:50:00.000Z" },
    { "id": 55, "ticketId": 101, "body": "Cần thay trục kéo giấy.", "isInternal": true,
      "author": { "id": 3, "fullName": "Trần Thị Bình", "role": "agent" }, "createdAt": "2026-11-15T09:10:00.000Z" }
  ],
  "meta": { "page": 1, "pageSize": 50, "total": 2 }
}
```
- **Lỗi:** `404 NOT_FOUND`.

### POST /api/tickets/:id/comments
- **Quyền:** người có quyền xem ticket. `isInternal = true` chỉ `agent`/`admin` được đặt.
- **Body:**
```json
{ "body": "Cần thay trục kéo giấy.", "isInternal": true }
```
`body` 1–2000 ký tự, văn bản thuần (front-end hiển thị đã escape). `isInternal` mặc định `false`.
- **Response 201:** `{ "data": <Comment> }`
- **Lỗi:** `400 VALIDATION_ERROR`; `403 FORBIDDEN` (employee gửi `isInternal: true`); `404 NOT_FOUND`; `409 CONFLICT` (ticket đã `closed`).

### POST /api/tickets/:id/attachments
- **Quyền:** người có quyền xem ticket (employee chỉ ticket của mình).
- **Request:** `multipart/form-data`, trường `file` (một file mỗi lần).
```
POST /api/tickets/101/attachments
Content-Type: multipart/form-data; boundary=----X
------X
Content-Disposition: form-data; name="file"; filename="anh-loi.png"
Content-Type: image/png
<binary>
------X--
```
- **Response 201:** `{ "data": <Attachment> }`
- **Lỗi:** `400 VALIDATION_ERROR` (thiếu file); `404 NOT_FOUND`; `409 CONFLICT` (đã đủ 5 file hoặc ticket `closed`); `413 PAYLOAD_TOO_LARGE`; `415 UNSUPPORTED_MEDIA_TYPE`.

### GET /api/attachments/:id/download
- **Quyền:** theo quyền xem ticket chứa attachment (kể cả ngoại lệ ticket mật).
- **Response 200:** nội dung file nhị phân, header `Content-Type` theo MIME đã lưu, `Content-Disposition: attachment; filename="anh-loi.png"`, `X-Content-Type-Options: nosniff`.
- **Lỗi:** `404 NOT_FOUND` (không tồn tại, ngoài phạm vi, hoặc file mất trên đĩa).

---

## 8. Dashboard

### GET /api/dashboard/summary
- **Quyền:** mọi vai trò đã đăng nhập; số liệu **chỉ tính trên ticket trong phạm vi của người gọi** (A/B/admin, kể cả ngoại lệ ticket mật).
- **Response 200:**
```json
{
  "data": {
    "total": 57,
    "byStatus":   { "open": 12, "in_progress": 20, "waiting": 5, "resolved": 15, "closed": 5 },
    "byPriority": { "low": 10, "medium": 30, "high": 14, "urgent": 3 },
    "byCategory": [ { "categoryId": 1, "name": "Phần mềm", "count": 22 },
                    { "categoryId": 3, "name": "Thiết bị ngoại vi", "count": 9 } ],
    "last14Days": [ { "date": "2026-11-02", "created": 4 }, { "date": "2026-11-03", "created": 6 } ],
    "dueSoon": [ { "id": "3f2b8a1e-5c4d-4e7a-9b60-1d2e3f4a5b6c", "code": "TCK-0101", "title": "Không in được máy in tầng 2",
                   "priority": "high", "status": "open", "dueAt": "2026-11-15T16:30:00.000Z",
                   "assignee": null } ]
  }
}
```
- `last14Days` đủ 14 phần tử, ngày không có ticket thì `created: 0`.
- `dueSoon`: ticket chưa `resolved`/`closed` có `dueAt` trong 4 giờ tới hoặc đã quá hạn, sắp theo `dueAt` tăng dần, tối đa 10.
- **Lỗi:** chỉ các lỗi chung.

---

## 9. Admin (chỉ `admin`; mọi endpoint dưới đây trả `403 FORBIDDEN` cho employee/agent)

### GET /api/admin/users
- **Query:** `q` (email hoặc họ tên), `role`, `isActive`, `departmentId`, `page`, `pageSize`.
- **Response 200:**
```json
{
  "data": [ { "id": 7, "email": "an.nguyen@itdesk.test", "fullName": "Nguyễn Văn An", "role": "employee",
              "isActive": true, "isLocked": false, "lockedUntil": null, "failedLoginCount": 0,
              "department": { "id": 2, "name": "Kế toán" }, "lastLoginAt": "2026-11-15T07:55:00.000Z",
              "createdAt": "2026-11-15T01:00:00.000Z" } ],
  "meta": { "page": 1, "pageSize": 20, "total": 12 }
}
```
Không bao giờ trả `passwordHash`.

### POST /api/admin/users
- **Body:**
```json
{ "email": "binh.tran@itdesk.test", "fullName": "Trần Thị Bình", "role": "agent",
  "departmentId": 1, "password": "TamThoi#12345" }
```
- **Response 201:** `{ "data": <User> }`
- **Lỗi:** `400 VALIDATION_ERROR` (email sai định dạng, mật khẩu yếu); `400 INVALID_DEPARTMENT`; `409 CONFLICT` (email đã tồn tại).

### PATCH /api/admin/users/:id
- **Body** (một hoặc nhiều trường): `{ "role": "agent", "isActive": true, "departmentId": 1 }`
- **Response 200:** `{ "data": <User> }`
- **Ràng buộc:** admin không được tự hạ vai trò hoặc tự vô hiệu hóa chính mình; không được để hệ thống còn 0 admin hoạt động. Đổi `role` và `isActive` luôn ghi audit log mức `warning`. Vô hiệu hóa tài khoản làm token hiện có không còn dùng được ở lần gọi kế tiếp.
- **Lỗi:** `400 VALIDATION_ERROR` (body rỗng); `400 INVALID_DEPARTMENT`; `404 NOT_FOUND`; `409 CONFLICT` (vi phạm ràng buộc trên).

### POST /api/admin/users/:id/unlock
- **Body:** không có.
- **Response 200:** `{ "data": <User với isLocked=false, failedLoginCount=0> }`
- **Lỗi:** `404 NOT_FOUND`; `409 CONFLICT` (tài khoản không đang bị khóa).

### GET /api/admin/departments
- **Response 200:**
```json
{ "data": [ { "id": 1, "name": "IT", "userCount": 4 }, { "id": 2, "name": "Kế toán", "userCount": 6 } ] }
```

### POST /api/admin/departments
- **Body:** `{ "name": "Nhân sự" }` (2–80 ký tự)
- **Response 201:** `{ "data": { "id": 4, "name": "Nhân sự", "userCount": 0 } }`
- **Lỗi:** `400 VALIDATION_ERROR`; `409 CONFLICT` (trùng tên).

### GET /api/admin/categories
- **Response 200:**
```json
{ "data": [ { "id": 1, "name": "Phần mềm", "isActive": true, "ticketCount": 22 } ] }
```
(khác `GET /api/categories`: trả cả danh mục đã tắt và số ticket.)

### POST /api/admin/categories
- **Body:** `{ "name": "Mạng và VPN" }` (2–80 ký tự)
- **Response 201:** `{ "data": { "id": 6, "name": "Mạng và VPN", "isActive": true, "ticketCount": 0 } }`
- **Lỗi:** `400 VALIDATION_ERROR`; `409 CONFLICT` (trùng tên).

### GET /api/admin/audit-logs
- **Query:**

| Tham số | Mô tả |
|---|---|
| `actorId` | Lọc theo người thực hiện |
| `action` | Lọc theo hành động (khớp chính xác), ví dụ `login_failed` |
| `from`, `to` | Khoảng thời gian ISO 8601 (bao gồm hai đầu); `from` ≤ `to` |
| `page`, `pageSize` | Phân trang (mặc định 50) |

Sắp xếp cố định theo `createdAt` giảm dần.

- **Hành động ghi log (`action`):** `login_success`, `login_failed`, `account_locked`, `password_changed`, `password_reset_requested`, `password_reset`, `role_changed`, `user_created`, `user_activated`, `user_deactivated`, `user_department_changed`, `user_unlocked`, `ticket_created`, `ticket_status_changed`, `ticket_assigned`, `ticket_updated`, `confidential_ticket_viewed`, `comment_created`, `attachment_uploaded`, `attachment_downloaded`, `department_created`, `category_created`, `forbidden_access`.
- **Response 200:**
```json
{
  "data": [ { "id": 9001, "actor": { "id": 1, "fullName": "Quản trị viên" }, "action": "role_changed",
              "entityType": "user", "entityId": "7",
              "metadata": { "from": "employee", "to": "agent" },
              "ip": "172.20.0.1", "userAgent": "Mozilla/5.0 ...", "createdAt": "2026-11-15T10:00:00.000Z" } ],
  "meta": { "page": 1, "pageSize": 50, "total": 230 }
}
```
`actor` là `null` với sự kiện chưa xác định người dùng (ví dụ `login_failed` với email không tồn tại; khi đó email thử nằm trong `metadata`, **không** ghi mật khẩu). Audit log chỉ đọc, không có API sửa/xóa.
- **Lỗi:** `400 VALIDATION_ERROR` (`from`/`to` sai định dạng, `from` > `to`).

---

## 10. Danh mục endpoint (đối chiếu)

| # | Method | Đường dẫn | Quyền |
|---|---|---|---|
| 1 | GET | `/api/health` | Công khai |
| 2 | POST | `/api/auth/login` | Công khai |
| 3 | GET | `/api/auth/me` | Mọi vai trò |
| 4 | POST | `/api/auth/change-password` | Mọi vai trò |
| 5 | POST | `/api/auth/forgot-password` | Công khai |
| 6 | POST | `/api/auth/reset-password` | Công khai (token) |
| 7 | GET | `/api/categories` | Mọi vai trò |
| 8 | GET | `/api/agents` | agent, admin |
| 9 | GET | `/api/tickets` | Mọi vai trò (theo phạm vi) |
| 10 | POST | `/api/tickets` | Mọi vai trò |
| 11 | GET | `/api/tickets/:id` | Mọi vai trò (theo phạm vi) |
| 12 | PATCH | `/api/tickets/:id` | Mọi vai trò (theo điều kiện C/D) |
| 13 | GET | `/api/tickets/:id/comments` | Mọi vai trò (theo phạm vi) |
| 14 | POST | `/api/tickets/:id/comments` | Mọi vai trò (theo phạm vi) |
| 15 | POST | `/api/tickets/:id/attachments` | Mọi vai trò (theo phạm vi) |
| 16 | GET | `/api/attachments/:id/download` | Mọi vai trò (theo phạm vi) |
| 17 | GET | `/api/dashboard/summary` | Mọi vai trò (theo phạm vi) |
| 18 | GET | `/api/admin/users` | admin |
| 19 | POST | `/api/admin/users` | admin |
| 20 | PATCH | `/api/admin/users/:id` | admin |
| 21 | POST | `/api/admin/users/:id/unlock` | admin |
| 22 | GET | `/api/admin/departments` | admin |
| 23 | POST | `/api/admin/departments` | admin |
| 24 | GET | `/api/admin/categories` | admin |
| 25 | POST | `/api/admin/categories` | admin |
| 26 | GET | `/api/admin/audit-logs` | admin |
