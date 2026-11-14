# syntax=docker/dockerfile:1
# Build context là thư mục itdesk/ (cần cả frontend/ và docker/nginx/).

# ---- Giai đoạn 1: build bản production ----
FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Gọi API qua đường dẫn tương đối; Nginx proxy /api về api
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ---- Giai đoạn 2: Nginx (không chạy bằng root) phục vụ tĩnh + reverse proxy ----
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
