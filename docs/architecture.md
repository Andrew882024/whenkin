# Architecture

The backend is an Express API that answers only `/api` requests with JSON; it serves no pages. In
Docker, the `web` container (Nginx, `infra/nginx/`) sends the built frontend files and forwards
`/api` to the `app` container, so both share one origin. Nginx keeps a copy of the page URLs from
`App/frontend/utils/routes.ts` to answer unknown pages with 404, and of the API's security headers;
change them together. In development, Vite serves the frontend and proxies `/api` to the API. Data
lives in PostgreSQL and is accessed only through Prisma.

## Folders

- `App/frontend`: `pages/` are URL-level screens, `components/` their parts, `api/` the browser's
  HTTP calls, `utils/` hooks and display helpers, `i18n/` translations.
- `App/frontend/components`: each component a page uses directly is a file there. If it has its own
  sub-components, it becomes a folder of the same name (`AvailabilityGrid/AvailabilityGrid.tsx`)
  holding them, one level deep. Sub-components used by several of these go in `shared/`.
- `App/backend/api`: one file per endpoint, including its queries.
- `App/backend/shared`: backend code used by several endpoints: validation, event loading,
  everyone-free calculation, retention, errors and the write limiter.
- `App/backend/db`: everything about the database: `schema.prisma`, `migrations/`, the Prisma CLI
  config `prisma.config.ts`, and `client.ts`, which creates the Prisma client. The generated client
  in `db/generated` is ignored by git and recreated by `pnpm install`. Run Prisma commands through
  the `db:*` package scripts, which pass the config's location.
- The frontend and backend share no code. Where both need the same type or rule (the event types,
  page routes, the expired-event message), each side keeps its own copy, so a change to one must be
  made in both.

## API

| Method | URL                                     | Handler              |
| ------ | --------------------------------------- | -------------------- |
| GET    | `/api/health`                           | `health.ts`          |
| GET    | `/api/retention`                        | `get-retention.ts`   |
| POST   | `/api/events`                           | `create-event.ts`    |
| GET    | `/api/events/:id`                       | `get-event.ts`       |
| POST   | `/api/events/:id/responses`             | `save-response.ts`   |
| PUT    | `/api/events/:id/responses/:responseId` | `save-response.ts`   |
| DELETE | `/api/events/:id/responses/:responseId` | `delete-response.ts` |

`app.ts` registers the routes and, for every request other than GET and HEAD, checks the `Origin`
header and applies a limit of 30 writes per minute per client. That limit is kept in memory, so it
only works with a single app process. JSON bodies are limited to 128 KiB.

## Saving responses

Each response has a `revision`, and each event a `schedule_revision`. Saving or deleting a response
runs in one transaction that first locks the event row, then checks that the event has not expired,
its schedule is unchanged and the response is still at the revision the browser loaded. A stale
schedule or response gets a 409: the browser shows the error and must load the latest version before
saving again. An expired event gets a 410. Locking the event row means writes to one event happen
one at a time.

The backend calculates when everyone is free (`shared/common-ground.ts`); the frontend only displays
it.

## Retention

The retention period is one row in `event_retention_config`, 12 months to start with. Expiry is not
stored: an event expires `months` calendar months after `created_at`, in UTC (Jan 31 + 1 month = Feb
28 or 29). Expired events return 410 and stay in the database; nothing deletes them.

## Database rules

Length limits (title 100, description 1000, names 60 characters), "end after start" for time ranges,
and the 1–1200 month range are CHECK constraints added by hand at the end of the first migration,
because `schema.prisma` cannot express them. A request that breaks one gets a 503.
