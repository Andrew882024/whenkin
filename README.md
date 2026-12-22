# Whenkin

Whenkin helps a group find a time to meet. Someone creates an event with specific dates or typical
weekdays, shares the link, and everyone marks when they are free. The page highlights the times when
everyone is available. Time zones are converted automatically. The interface is in English and
Simplified Chinese.

Anyone with an event link can view, edit and delete its responses. Links expire 12 months after
creation by default.

## Run with Docker

```sh
docker compose up --build
```

Open <http://localhost:3000>. Compose starts PostgreSQL, applies the migrations, then starts the
app. `docker compose down` stops it and keeps the database volume; `docker compose down -v` also
deletes the database.

## Develop locally

Needs Node.js 22.13+ and pnpm 11.25.0. Copy `.env.example` to `.env`, then:

```sh
pnpm install --frozen-lockfile   # also runs prisma generate
docker compose up -d db          # only the database
pnpm db:migrate
pnpm dev                         # Vite on :5173, API on :3000
```

pnpm skips `prisma generate` when nothing needs installing, so after pulling a schema change run
`pnpm exec prisma generate`.

## Commands

| Command                             | What it does                                          |
| ----------------------------------- | ----------------------------------------------------- |
| `pnpm dev`                          | Frontend and API with live reload                     |
| `pnpm check`                        | TypeScript check                                      |
| `pnpm lint`                         | ESLint                                                |
| `pnpm format` / `pnpm format:check` | Format source / check formatting                      |
| `pnpm check:lines`                  | Enforce the 100-character line limit                  |
| `pnpm build` / `pnpm start`         | Build, then run the built server on :3000             |
| `pnpm db:migrate`                   | Apply pending Prisma migrations                       |
| `pnpm db:cleanup --dry-run`         | Count events past their retention period              |
| `pnpm db:cleanup`                   | Delete those events and their responses               |
| `pnpm db:cleanup --months 6`        | Save a new retention period, then delete expired ones |

To change the database schema, edit `prisma/schema.prisma` and run
`pnpm exec prisma migrate dev --name <change>`. Never edit a migration that was already applied.

## Configuration

- `DATABASE_URL`: PostgreSQL URL for the server, the Prisma CLI and cleanup.
- `PORT` (or `API_PORT`) and `HOST`: server listener, default `127.0.0.1:3000`.
- `PUBLIC_ORIGIN`: public site origin, used to check where writes come from. Leave unset in
  development.
- `TRUST_PROXY`: set `true` only behind a proxy that overwrites forwarded headers.
- `DB_PASSWORD`, `DB_PORT`, `APP_PORT`: Compose database password and host ports.
- `DOMAIN`: domain for the optional Caddy HTTPS proxy.

Compose builds its own `DATABASE_URL` from `DB_PASSWORD`, so a password containing `@`, `:` or `/`
must be percent-encoded.

## Code map

```text
App/
  frontend/   React pages, components, browser API calls, hooks and translations
  backend/    Express server: api/ has one file per endpoint, db/ the Prisma client,
              cleanup.ts the retention cleanup command
  shared/     Types and time/date rules used by both sides
prisma/       Database schema and migrations
infra/        Dockerfile, Caddyfile and build/format scripts
```

See [architecture](docs/architecture.md) for how the pieces fit together and
[deployment](docs/deployment.md) for running it on a server.
