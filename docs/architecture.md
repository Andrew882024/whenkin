# Architecture

Whenkin is a single application with a React/Vite browser frontend, an Express/Node.js HTTP backend
and PostgreSQL. Production serves the frontend and API from one origin. Development uses Vite's
`/api` proxy.

## Boundaries

- `App/frontend/pages`: complete pages selected by URL. Components used inside pages belong in
  `components`.
- `App/frontend/api`: browser requests. The browser never imports a database connection or backend
  implementation.
- `App/backend/api`: each file owns one endpoint's processing and queries. There is no extra
  controller/service/repository hierarchy.
- `App/backend/shared`: genuinely reused backend validation, event loading, common-time calculation
  and error handling.
- `App/backend/db`: Prisma client setup. The schema and migrations live in `prisma/`; the generated
  client in `App/backend/db/generated` is ignored and recreated by `pnpm install`.
- `App/shared`: request/response types, pure time/date rules and route recognition. It imports
  neither frontend translations nor backend connections.
- `infra`: container and deployment configuration. These are independent from business rules.

## Popup components

The event page composes display controls. `useEventResponse` keeps drafts, explicit saving, revision
checks, responder switching and deletion coordinated; `useEventSync` handles loading, refresh and
expiry. Edits stay local until Save Availability is clicked; switching responders does not save them
implicitly. `AvailabilityGrid` manages layout/gestures and delegates single-block rendering to
`AvailabilityCell`. These hooks remain in the existing frontend `utils` directory. See
[code readability](code-style.md) for the full directory conventions.

Use `App/frontend/components/PopupSurface.tsx` for new popup surfaces. Its stylesheet owns the
shared white background, teal border, rounded corners and shadow; individual components only define
layout and interaction. `Toast` and `useNotice` provide the anchored, automatically dismissed field
reminders used for both event names and responder names. `AnchoredPanel` adds positioning for
availability inspection and the small deletion confirmation. Sharing, time-zone menus and Quick
Guide cards reuse the same surface while retaining their existing behavior.

Required-field reminders use `useNotice().notifyRequired(message, field)`: it animates the page or
containing scroll panel over 650ms, focuses with `preventScroll`, then shows the reminder. Short
desktop moves use the same duration as longer mobile moves. It yields to manual interaction, cancels
pending feedback when dismissed or unmounted and respects reduced-motion settings. New required
fields should use this shared flow. `EditableSelect` provides the month/year comboboxes; only an
allowed option can be committed. `pages/EventUnavailablePage.tsx` handles expired and missing event
states inside the existing event route, with policy and recovery links. Network/server failures
retain their separate error state.

## HTTP endpoints

| Method | URL                                     | Handler                              |
| ------ | --------------------------------------- | ------------------------------------ |
| GET    | `/api/health`                           | `App/backend/api/health.ts`          |
| GET    | `/api/retention`                        | `App/backend/api/get-retention.ts`   |
| POST   | `/api/events`                           | `App/backend/api/create-event.ts`    |
| GET    | `/api/events/:id`                       | `App/backend/api/get-event.ts`       |
| POST   | `/api/events/:id/responses`             | `App/backend/api/create-response.ts` |
| PUT    | `/api/events/:id/responses/:responseId` | `App/backend/api/update-response.ts` |
| DELETE | `/api/events/:id/responses/:responseId` | `App/backend/api/delete-response.ts` |

Each handler receives the Prisma client explicitly. Endpoint URLs and response shapes are retained.
JSON request bodies are limited to 128 KiB. Public errors do not expose database connection details.
Write-origin checks and the bounded write limiter remain in `app.ts`.

## Data consistency

Response create/update/delete operations each run in one Prisma transaction. The transaction first
locks the event row, then rechecks the schedule revision, the event's expiry and the response
revision, so concurrent writes to one event run one at a time and stale writes fail with 409.
Deleting a response cascades only to its availability. The backend computes everyone-free
intersections; the frontend displays and highlights them.

Event expiry is not stored: it is computed from `created_at` and the retention policy, as described
in [retention](retention.md). Length and range rules are CHECK constraints in the migration SQL,
because the Prisma schema cannot express them.

Prisma's PostgreSQL adapter uses one bounded connection pool.

## Deployment

The image includes frontend assets, the compiled backend and cleanup command, and the Prisma schema
and migrations. PostgreSQL runs separately with a named data volume. Compose waits for PostgreSQL
readiness and successful migrations before starting the application. The application health check
verifies database access.

The optional production Compose override supplies Caddy for HTTPS. Existing servers that already run
Nginx, Caddy or another ingress should reuse that proxy instead of creating a competing listener on
ports 80/443.

One Node process is the initial deployment. The write limiter is intentionally per-process; a
deployment with multiple app instances must select a shared limiter or apply the limit at its
trusted ingress.

## Build output and migrations

Build output is separated: `dist/client` contains the frontend and `dist/node` contains the Node
backend.

Prisma Migrate records applied migrations in the `_prisma_migrations` table, and
`prisma migrate deploy` applies only migration folders not recorded there. It does not detect edits
to a migration that was already applied, so change the schema with a new migration rather than by
editing an old one.
