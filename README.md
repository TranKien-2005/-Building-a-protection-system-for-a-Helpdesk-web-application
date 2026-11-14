# Building-a-protection-system-for-a-Helpdesk-web-application

# ITDesk

Hệ thống Helpdesk/ticket nội bộ, dùng làm đối tượng cho đồ án An ninh mạng.
**Chỉ chạy trong lab, dữ liệu hoàn toàn giả, không đưa ra Internet.**

## Công nghệ
- Front-end: React 18, Vite, TypeScript, Tailwind, shadcn/ui, TanStack Query
- Back-end: Node.js 20, Express, PostgreSQL 16
- Triển khai: Docker Compose

## Cấu trúc
`backend/` API · `frontend/` giao diện · `docs/` tài liệu · `docker/` Nginx và script

## Chạy
```bash
# Cài phụ thuộc (cần Node >= 20)
cd backend && npm install
cd ../frontend && npm install

# Cấu hình
cp backend/.env.example backend/.env     # rồi sửa các giá trị change_me

# Dev (từng bước sẽ bổ sung)
cd backend && npm run dev
cd frontend && npm run dev

# Toàn hệ thống (sau khi có docker-compose.yml)
docker compose up --build
```

Lint/format: `npm run lint` và `npm run format` trong từng thư mục.
