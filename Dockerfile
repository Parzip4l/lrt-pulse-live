# Tahap 1: Build aplikasi React
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependensi sesuai package-lock.json (reproducible build)
COPY package.json package-lock.json ./
RUN npm ci

# Salin sisa kode sumber proyek lalu build produksi
COPY . .
RUN npm run build

# Tahap 2: Nginx (static + reverse proxy) dan layanan penumpang Node
FROM nginx:1.27-alpine AS runner

# Server-side login service, without additional npm dependencies.
RUN apk add --no-cache nodejs

COPY server/ /app/server/
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf

# Jalankan sebagai user non-root "nginx": siapkan direktori yang perlu ditulis,
# pindahkan pid file ke /tmp, dan hapus direktif "user" (hanya berlaku untuk root).
RUN sed -i -e '/^user /d' -e 's#^pid .*#pid /tmp/nginx.pid;#' /etc/nginx/nginx.conf \
 && chown -R nginx:nginx /var/cache/nginx /var/log/nginx \
 && chown -R root:root /app/server /usr/share/nginx/html /etc/nginx \
 && chmod -R a+rX /app/server /usr/share/nginx/html

USER nginx

# Port 4023 (>1024, tidak butuh root)
EXPOSE 4023

# Jalankan layanan penumpang dan Nginx dalam container yang sama
CMD ["node", "/app/server/start.mjs"]
