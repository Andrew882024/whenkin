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

Open <http://localhost:3000>. Compose starts PostgreSQL, applies the migrations, then starts the API
(`app`) and the frontend (`web`). `docker compose down` stops it and keeps the database volume;
`docker compose down -v` also deletes the database.

## Develop locally

Needs Node.js 22.13+ and pnpm 11.25.0. Copy `.env.example` to `.env`, then:

```sh
pnpm install --frozen-lockfile   # also runs prisma generate
docker compose up -d db          # only the database
pnpm db:migrate
pnpm dev                         # Vite on :5173, API on :3000
```

pnpm skips `prisma generate` when nothing needs installing, so after pulling a schema change run
`pnpm db:generate`.

## Commands

| Command                             | What it does                           |
| ----------------------------------- | -------------------------------------- |
| `pnpm dev`                          | Frontend and API with live reload      |
| `pnpm check`                        | TypeScript check                       |
| `pnpm lint`                         | ESLint                                 |
| `pnpm format` / `pnpm format:check` | Format source / check formatting       |
| `pnpm check:lines`                  | Enforce the 100-character line limit   |
| `pnpm build` / `pnpm start`         | Build, then run the built API on :3000 |
| `pnpm db:migrate`                   | Apply pending Prisma migrations        |

To change the database schema, edit `App/backend/db/schema.prisma` and run
`pnpm db:migrate:dev --name <change>`. Never edit a migration that was already applied.

## Configuration

- `DATABASE_URL`: PostgreSQL URL for the server and the Prisma CLI.
- `PORT` (or `API_PORT`) and `HOST`: server listener, default `127.0.0.1:3000`.
- `PUBLIC_ORIGIN`: public site origin, used to check where writes come from. Leave unset in
  development.
- `TRUST_PROXY`: set `true` only behind a proxy that overwrites forwarded headers.
- `DB_PASSWORD`, `DB_PORT`, `APP_PORT`: Compose database password and host ports (`APP_PORT` is the
  site, served by the `web` container).
- `DOMAIN`: public domain, used by `compose.production.yaml` to set `PUBLIC_ORIGIN`.

Compose builds its own `DATABASE_URL` from `DB_PASSWORD`, so a password containing `@`, `:` or `/`
must be percent-encoded.

## Code map

```text
App/
  frontend/   React pages, components, browser API calls, hooks and translations
  backend/    Express server: api/ has one file per endpoint, db/ the database schema,
              migrations and Prisma client
infra/        Dockerfile, nginx/ (frontend server) and build/format scripts
```

See [architecture](docs/architecture.md) for how the pieces fit together and
[deployment](docs/deployment.md) for running it on a server.
