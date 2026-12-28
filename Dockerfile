# 1. Linux + Node + OpenSSL (Prisma needs it), then install and build, same as on your computer
FROM node:24-slim AS build
RUN apt-get update && apt-get install -y openssl
RUN npm install --global pnpm@11.25.0
WORKDIR /app
COPY . .
# The last part deletes pnpm's download cache, which is never used again inside the image
RUN pnpm install --frozen-lockfile && pnpm run build && rm -rf /root/.local/share/pnpm /root/.cache

# 2. Backend container: the machine above, started with the command pnpm start runs
FROM build AS api
ENV HOST=0.0.0.0
CMD ["node", "dist/node/backend/server.js"]

# 3. Frontend container: Nginx with its rules and the built pages
FROM nginx:alpine AS web
COPY --from=build /app/dist/client /app
COPY <<'EOF' /etc/nginx/conf.d/default.conf
server {
  listen 80;
  root /app;

  # Pages: send the file, or index.html so React shows the right page
  location / {
    try_files $uri /index.html;
    add_header Cache-Control no-cache;
    add_header Content-Security-Policy "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'";
  }

  # API: pass to the backend container
  location /api {
    proxy_pass http://api:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
EOF
