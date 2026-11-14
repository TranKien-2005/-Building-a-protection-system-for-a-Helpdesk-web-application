# ITDesk — Front-end

React 18 + Vite + TypeScript + Tailwind. Gọi API theo [../docs/api-contract.md](../docs/api-contract.md). Chỉ dùng trong lab, dữ liệu giả.

## Chạy

```bash
npm install
npm run dev        # http://localhost:5173, proxy /api -> http://localhost:4000
npm run build      # kiểm tra kiểu (tsc) rồi build production vào dist/
npm run lint
```

Cấu hình (xem `.env.example`):
- `VITE_API_URL`: mặc định `/api`. Trong Docker, Nginx phục vụ `dist/` và proxy `/api` sang back-end nên không cần đổi.
- `VITE_PROXY_TARGET`: chỉ cho `npm run dev`, địa chỉ back-end (mặc định `http://localhost:4000`).

Tài khoản thử (mật khẩu = `SEED_PASSWORD` của back-end): `employee1@itdesk.local` (nhân viên), `agent1@itdesk.local` (kỹ thuật viên), `admin@itdesk.local` (quản trị).

## Cấu trúc

```
src/api         client (token, lỗi, 401), types, hook TanStack Query
src/components  DataTable, Badges, EmptyState, Modal/ConfirmDialog, FileDropzone, FilterChip, Markdown...
src/layouts     AppLayout (sidebar + topbar), AuthLayout, Guards (đăng nhập / vai trò)
src/pages       Auth, Dashboard, Tickets (bảng + Kanban), TicketDetail, NewTicket, Admin*, Profile
```

## Bảo mật phía client
- Token ở `sessionStorage`; 401 ở bất kỳ request nào sẽ xóa phiên và về trang đăng nhập.
- Không dùng `dangerouslySetInnerHTML`. Markdown qua `react-markdown` + `rehype-sanitize`, bỏ thẻ `img`, liên kết `javascript:` bị loại.
- Route guard theo vai trò chỉ để thân thiện; quyền thật luôn do back-end kiểm tra.
