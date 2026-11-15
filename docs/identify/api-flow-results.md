# Kết quả kiểm tra luồng API theo 3 vai trò (baseline)

Môi trường: Docker Compose, http://localhost:8080, dữ liệu giả. Token JWT đã được ẩn.

### [anon] GET /api/health → **200**
```json
{"data":{"status":"ok","db":"up","uptime":580.789306265}}
```

### [anon] GET /api/tickets → **401**
```json
{"error":{"code":"UNAUTHENTICATED","message":"Bạn cần đăng nhập.","details":[]}}
```

### [anon] POST /api/auth/login → **401**
Body: `{"email":"employee1@itdesk.local","password":"sai-mat-khau"}`
```json
{"error":{"code":"UNAUTHENTICATED","message":"Email hoặc mật khẩu không đúng.","details":[]}}
```

### [employee] POST /api/auth/login → **200**
Body: `{"email":"employee1@itdesk.local","password":"***"}`
```json
{"data":{"token":"<JWT ẩn>","expiresIn":2592000,"user":{"id":5,"email":"employee1@itdesk.local","fullName":"Nguyễn Văn An","role":"employee","isActive":true,"isLocked":false,"department":{"id":3,"name":"Kế toán"},"createdAt":"2026-10-15T06:34:34.271Z"}}}
```

### [agent] POST /api/auth/login → **200**
Body: `{"email":"agent1@itdesk.local","password":"***"}`
```json
{"data":{"token":"<JWT ẩn>","expiresIn":2592000,"user":{"id":2,"email":"agent1@itdesk.local","fullName":"Trần Thị Bình","role":"agent","isActive":true,"isLocked":false,"department":{"id":1,"name":"IT"},"createdAt":"2026-10-15T03:34:34.269Z"}}}
```

### [admin] POST /api/auth/login → **200**
Body: `{"email":"admin@itdesk.local","password":"***"}`
```json
{"data":{"token":"<JWT ẩn>","expiresIn":2592000,"user":{"id":1,"email":"admin@itdesk.local","fullName":"Quản trị viên Lab","role":"admin","isActive":true,"isLocked":false,"department":{"id":1,"name":"IT"},"createdAt":"2026-10-15T02:34:34.267Z"}}}
```

### [employee] GET /api/auth/me → **200**
```json
{"data":{"id":5,"email":"employee1@itdesk.local","fullName":"Nguyễn Văn An","role":"employee","isActive":true,"isLocked":false,"department":{"id":3,"name":"Kế toán"},"createdAt":"2026-10-15T06:34:34.271Z"}}
```

### [employee] GET /api/categories → **200**
```json
{"data":[{"id":5,"name":"Email"},{"id":6,"name":"Khác"},{"id":3,"name":"Mạng"},{"id":1,"name":"Phần cứng"},{"id":2,"name":"Phần mềm"},{"id":4,"name":"Tài khoản & quyền truy cập"}]}
```

### [employee] GET /api/agents → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [employee] GET /api/tickets?pageSize=3 → **200**
```json
{"data":[{"id":"cf8e9f4a-b517-48b4-9a25-a5bc3f889bfe","code":"TCK-0051","title":"Thay chuột và lót chuột","status":"in_progress","priority":"urgent","isConfidential":false,"category":{"id":6,"name":"Khác"},"department":{"id":3,"name":"Kế toán"},"requester":{"id":5,"fullName":"Nguyễn Văn An"},"assignee":{"id":4,"fullName":"Phạm Minh Đức"},"dueAt":"2026-11-15T02:58:34.359Z","isOverdue":false,"attachmentCount":0,"commentCount":4,"createdAt":"2026-11-14T22:58:34.359Z","updatedAt":"2026-11-15T00:58:3
```

### [employee] GET /api/dashboard/summary → **200**
```json
{"data":{"total":6,"byStatus":{"open":1,"in_progress":1,"waiting":1,"resolved":1,"closed":2},"byPriority":{"low":1,"medium":1,"high":2,"urgent":2},"byCategory":[{"categoryId":2,"name":"Phần mềm","count":3},{"categoryId":6,"name":"Khác","count":2},{"categoryId":4,"name":"Tài khoản & quyền truy cập","count":1}],"last14Days":[{"date":"2026-11-02","created":0},{"date":"2026-11-03","created":0},{"date":"2026-11-04","created":0},{"date":"2026-11-05","created":0},{"date":"2026-11-06","created":0},{"dat
```

### [employee] GET /api/admin/users → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [employee] GET /api/admin/departments → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [employee] GET /api/admin/categories → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [employee] GET /api/admin/audit-logs?pageSize=2 → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [agent] GET /api/auth/me → **200**
```json
{"data":{"id":2,"email":"agent1@itdesk.local","fullName":"Trần Thị Bình","role":"agent","isActive":true,"isLocked":false,"department":{"id":1,"name":"IT"},"createdAt":"2026-10-15T03:34:34.269Z"}}
```

### [agent] GET /api/categories → **200**
```json
{"data":[{"id":5,"name":"Email"},{"id":6,"name":"Khác"},{"id":3,"name":"Mạng"},{"id":1,"name":"Phần cứng"},{"id":2,"name":"Phần mềm"},{"id":4,"name":"Tài khoản & quyền truy cập"}]}
```

### [agent] GET /api/agents → **200**
```json
{"data":[{"id":3,"fullName":"Lê Quốc Cường","department":{"id":1,"name":"IT"}},{"id":4,"fullName":"Phạm Minh Đức","department":{"id":1,"name":"IT"}},{"id":2,"fullName":"Trần Thị Bình","department":{"id":1,"name":"IT"}}]}
```

### [agent] GET /api/tickets?pageSize=3 → **200**
```json
{"data":[{"id":"8ed172cb-2635-4259-921c-99957687e97b","code":"TCK-0060","title":"Phần mềm thiết kế báo hết bản quyền","status":"in_progress","priority":"high","isConfidential":false,"category":{"id":2,"name":"Phần mềm"},"department":{"id":4,"name":"Kinh doanh"},"requester":{"id":13,"fullName":"Đỗ Hoài Nam"},"assignee":{"id":2,"fullName":"Trần Thị Bình"},"dueAt":"2026-11-15T09:46:34.375Z","isOverdue":false,"attachmentCount":0,"commentCount":2,"createdAt":"2026-11-15T01:46:34.375Z","updatedAt":"20
```

### [agent] GET /api/dashboard/summary → **200**
```json
{"data":{"total":28,"byStatus":{"open":10,"in_progress":6,"waiting":4,"resolved":4,"closed":4},"byPriority":{"low":9,"medium":8,"high":6,"urgent":5},"byCategory":[{"categoryId":2,"name":"Phần mềm","count":7},{"categoryId":5,"name":"Email","count":5},{"categoryId":3,"name":"Mạng","count":5},{"categoryId":4,"name":"Tài khoản & quyền truy cập","count":5},{"categoryId":6,"name":"Khác","count":3},{"categoryId":1,"name":"Phần cứng","count":3}],"last14Days":[{"date":"2026-11-02","created":0},{"date":"2
```

### [agent] GET /api/admin/users → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [agent] GET /api/admin/departments → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [agent] GET /api/admin/categories → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [agent] GET /api/admin/audit-logs?pageSize=2 → **403**
```json
{"error":{"code":"FORBIDDEN","message":"Bạn không có quyền thực hiện thao tác này.","details":[]}}
```

### [admin] GET /api/auth/me → **200**
```json
{"data":{"id":1,"email":"admin@itdesk.local","fullName":"Quản trị viên Lab","role":"admin","isActive":true,"isLocked":false,"department":{"id":1,"name":"IT"},"createdAt":"2026-10-15T02:34:34.267Z"}}
```

### [admin] GET /api/categories → **200**
```json
{"data":[{"id":5,"name":"Email"},{"id":6,"name":"Khác"},{"id":3,"name":"Mạng"},{"id":1,"name":"Phần cứng"},{"id":2,"name":"Phần mềm"},{"id":4,"name":"Tài khoản & quyền truy cập"}]}
```

### [admin] GET /api/agents → **200**
```json
{"data":[{"id":3,"fullName":"Lê Quốc Cường","department":{"id":1,"name":"IT"}},{"id":4,"fullName":"Phạm Minh Đức","department":{"id":1,"name":"IT"}},{"id":2,"fullName":"Trần Thị Bình","department":{"id":1,"name":"IT"}}]}
```

### [admin] GET /api/tickets?pageSize=3 → **200**
```json
{"data":[{"id":"8ed172cb-2635-4259-921c-99957687e97b","code":"TCK-0060","title":"Phần mềm thiết kế báo hết bản quyền","status":"in_progress","priority":"high","isConfidential":false,"category":{"id":2,"name":"Phần mềm"},"department":{"id":4,"name":"Kinh doanh"},"requester":{"id":13,"fullName":"Đỗ Hoài Nam"},"assignee":{"id":2,"fullName":"Trần Thị Bình"},"dueAt":"2026-11-15T09:46:34.375Z","isOverdue":false,"attachmentCount":0,"commentCount":2,"createdAt":"2026-11-15T01:46:34.375Z","updatedAt":"20
```

### [admin] GET /api/dashboard/summary → **200**
```json
{"data":{"total":60,"byStatus":{"open":12,"in_progress":12,"waiting":12,"resolved":12,"closed":12},"byPriority":{"low":15,"medium":15,"high":15,"urgent":15},"byCategory":[{"categoryId":5,"name":"Email","count":10},{"categoryId":6,"name":"Khác","count":10},{"categoryId":3,"name":"Mạng","count":10},{"categoryId":1,"name":"Phần cứng","count":10},{"categoryId":2,"name":"Phần mềm","count":10},{"categoryId":4,"name":"Tài khoản & quyền truy cập","count":10}],"last14Days":[{"date":"2026-11-02","created"
```

### [admin] GET /api/admin/users → **200**
```json
{"data":[{"id":1,"email":"admin@itdesk.local","fullName":"Quản trị viên Lab","role":"admin","isActive":true,"isLocked":false,"department":{"id":1,"name":"IT"},"createdAt":"2026-10-15T02:34:34.267Z","lockedUntil":null,"failedLoginCount":0,"lastLoginAt":"2026-11-15T02:44:16.073Z"},{"id":2,"email":"agent1@itdesk.local","fullName":"Trần Thị Bình","role":"agent","isActive":true,"isLocked":false,"department":{"id":1,"name":"IT"},"createdAt":"2026-10-15T03:34:34.269Z","lockedUntil":null,"failedLoginCou
```

### [admin] GET /api/admin/departments → **200**
```json
{"data":[{"id":1,"name":"IT","userCount":5},{"id":2,"name":"Nhân sự","userCount":3},{"id":3,"name":"Kế toán","userCount":3},{"id":4,"name":"Kinh doanh","userCount":3}]}
```

### [admin] GET /api/admin/categories → **200**
```json
{"data":[{"id":1,"name":"Phần cứng","isActive":true,"ticketCount":10},{"id":2,"name":"Phần mềm","isActive":true,"ticketCount":10},{"id":3,"name":"Mạng","isActive":true,"ticketCount":10},{"id":4,"name":"Tài khoản & quyền truy cập","isActive":true,"ticketCount":10},{"id":5,"name":"Email","isActive":true,"ticketCount":10},{"id":6,"name":"Khác","isActive":true,"ticketCount":10}]}
```

### [admin] GET /api/admin/audit-logs?pageSize=2 → **200**
```json
{"data":[{"id":197,"actor":{"id":2,"fullName":"Trần Thị Bình"},"action":"forbidden_access","entityType":"route","entityId":"/api/admin/audit-logs","metadata":{"method":"GET"},"ip":"172.19.0.1","userAgent":"node","createdAt":"2026-11-15T02:44:16.269Z"},{"id":196,"actor":{"id":2,"fullName":"Trần Thị Bình"},"action":"forbidden_access","entityType":"route","entityId":"/api/admin/categories","metadata":{"method":"GET"},"ip":"172.19.0.1","userAgent":"node","createdAt":"2026-11-15T02:44:16.263Z"}],"met
```

### [employee] GET /api/categories → **200**
```json
{"data":[{"id":5,"name":"Email"},{"id":6,"name":"Khác"},{"id":3,"name":"Mạng"},{"id":1,"name":"Phần cứng"},{"id":2,"name":"Phần mềm"},{"id":4,"name":"Tài khoản & quyền truy cập"}]}
```

### [employee] POST /api/tickets → **201**
Body: `{"title":"[TEST B] Kiểm thử luồng","description":"Dữ liệu giả để kiểm thử Identify","priority":"low","categoryId":5}`
```json
{"data":{"id":"b17a5976-103d-43cc-a638-bc2edc642578","code":"TCK-0061","title":"[TEST B] Kiểm thử luồng","description":"Dữ liệu giả để kiểm thử Identify","status":"open","priority":"low","isConfidential":false,"category":{"id":5,"name":"Email"},"department":{"id":3,"name":"Kế toán"},"requester":{"id":5,"fullName":"Nguyễn Văn An"},"assignee":null,"dueAt":"2026-11-18T02:44:16.337Z","isOverdue":false,"attachmentCount":0,"commentCount":0,"createdAt":"2026-11-15T02:44:16.337Z","updatedAt":"2026-11-15
```

### [employee] GET /api/tickets/b17a5976-103d-43cc-a638-bc2edc642578 → **200**
```json
{"data":{"id":"b17a5976-103d-43cc-a638-bc2edc642578","code":"TCK-0061","title":"[TEST B] Kiểm thử luồng","description":"Dữ liệu giả để kiểm thử Identify","status":"open","priority":"low","isConfidential":false,"category":{"id":5,"name":"Email"},"department":{"id":3,"name":"Kế toán"},"requester":{"id":5,"fullName":"Nguyễn Văn An"},"assignee":null,"dueAt":"2026-11-18T02:44:16.337Z","isOverdue":false,"attachmentCount":0,"commentCount":0,"createdAt":"2026-11-15T02:44:16.337Z","updatedAt":"2026-11-15
```

### [employee] POST /api/tickets/b17a5976-103d-43cc-a638-bc2edc642578/comments → **201**
Body: `{"body":"bình luận thử"}`
```json
{"data":{"id":179,"ticketId":"b17a5976-103d-43cc-a638-bc2edc642578","body":"bình luận thử","isInternal":false,"author":{"id":5,"fullName":"Nguyễn Văn An","role":"employee"},"createdAt":"2026-11-15T02:44:16.362Z"}}
```

### [agent] PATCH /api/tickets/b17a5976-103d-43cc-a638-bc2edc642578 → **200**
Body: `{"status":"in_progress"}`
```json
{"data":{"id":"b17a5976-103d-43cc-a638-bc2edc642578","code":"TCK-0061","title":"[TEST B] Kiểm thử luồng","description":"Dữ liệu giả để kiểm thử Identify","status":"in_progress","priority":"low","isConfidential":false,"category":{"id":5,"name":"Email"},"department":{"id":3,"name":"Kế toán"},"requester":{"id":5,"fullName":"Nguyễn Văn An"},"assignee":null,"dueAt":"2026-11-18T02:44:16.337Z","isOverdue":false,"attachmentCount":0,"commentCount":1,"createdAt":"2026-11-15T02:44:16.337Z","updatedAt":"202
```

### [admin] GET /api/tickets/b17a5976-103d-43cc-a638-bc2edc642578 → **200**
```json
{"data":{"id":"b17a5976-103d-43cc-a638-bc2edc642578","code":"TCK-0061","title":"[TEST B] Kiểm thử luồng","description":"Dữ liệu giả để kiểm thử Identify","status":"in_progress","priority":"low","isConfidential":false,"category":{"id":5,"name":"Email"},"department":{"id":3,"name":"Kế toán"},"requester":{"id":5,"fullName":"Nguyễn Văn An"},"assignee":null,"dueAt":"2026-11-18T02:44:16.337Z","isOverdue":false,"attachmentCount":0,"commentCount":1,"createdAt":"2026-11-15T02:44:16.337Z","updatedAt":"202
```

### [employee2] GET /api/tickets/b17a5976-103d-43cc-a638-bc2edc642578 → **401**
```json
{"error":{"code":"UNAUTHENTICATED","message":"Bạn cần đăng nhập.","details":[]}}
```
