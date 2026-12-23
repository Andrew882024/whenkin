FROM node:24-bookworm-slim AS build
WORKDIR /app
# Prisma's migration engine needs OpenSSL, which the slim image does not include.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# Installing runs prisma generate, which reads the Prisma config and schema.
COPY App/backend/db/prisma.config.ts App/backend/db/schema.prisma ./App/backend/db/
RUN pnpm install --frozen-lockfile
COPY App ./App
COPY tsconfig.json vite.config.ts ./
COPY infra/build.js ./infra/build.js
RUN pnpm run build && pnpm prune --prod

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
# Prisma's migration engine needs OpenSSL, which the slim image does not include.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist/node ./dist/node
# The migrate service runs prisma migrate deploy from this same image.
COPY App/backend/db/prisma.config.ts App/backend/db/schema.prisma ./App/backend/db/
COPY App/backend/db/migrations ./App/backend/db/migrations
COPY App/backend/tools ./App/backend/tools
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD node App/backend/tools/healthcheck.js
CMD ["node", "dist/node/backend/server.js"]

# The frontend: Nginx sends the built files and forwards /api to the app service.
FROM nginxinc/nginx-unprivileged:stable-alpine AS web
COPY infra/nginx/site.conf /etc/nginx/conf.d/default.conf
COPY infra/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist/client /srv/whenkin
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
