# syntax=docker/dockerfile:1

# ---- Giai đoạn 1: cài thư viện production ----
# bcrypt dùng binary dựng sẵn cho linux glibc nên không cần công cụ biên dịch. Nếu sau này đổi
# sang bản không có binary, thêm: apt-get install -y python3 make g++ ở giai đoạn này.
FROM node:20-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---- Giai đoạn 2: ảnh chạy, gọn và không chứa công cụ build ----
FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY migrations ./migrations
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# uploads và log do volume đặt tên gắn vào; tạo sẵn và cấp quyền cho user không phải root
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
 && chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /app/uploads /var/log/itdesk \
 && chown -R node:node /app /var/log/itdesk

USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["docker-entrypoint.sh"]
