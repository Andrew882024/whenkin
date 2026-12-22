FROM node:24-bookworm-slim AS build
WORKDIR /app
# Prisma's migration engine needs OpenSSL, which the slim image does not include.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc prisma.config.ts ./
# Installing runs prisma generate, which reads the schema.
COPY prisma ./prisma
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
COPY --from=build /app/dist ./dist
# The migrate service runs prisma migrate deploy from this same image.
COPY prisma.config.ts ./
COPY prisma ./prisma
COPY App/backend/tools ./App/backend/tools
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD node App/backend/tools/healthcheck.js
CMD ["node", "dist/node/backend/server.js"]
