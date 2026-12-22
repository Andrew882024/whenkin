# Retention and Manual Cleanup

The administrator-controlled duration is a positive whole number of **calendar months**. Its initial
value is **12**, equivalent to one calendar year in UTC. Month-end dates clamp to the last valid
day: January 31 plus one month becomes February 28, and February 29 plus 12 months becomes February
28 of the following year. Responding and editing do not extend a deadline.

## Configuration

The policy is the single row of `event_retention_config`, inserted with 12 months by the initial
migration. Expiry dates are not stored: `App/backend/shared/retention.ts` computes each event's
deadline from its `created_at` and the current month count, so changing the policy moves every
event's deadline at once.

Month counts must be whole numbers from 1 to 1200; a CHECK constraint enforces the same range. Only
the cleanup command below changes the policy. No visitor API can change it or run cleanup.

The supported public metadata endpoint is `GET /api/retention`, returning
`{ "value": 12, "unit": "month" }`. `EventLimits` is the shared presentation component for the
creation form, response-page footer, unavailable-event explanation and policy duration text.
Translation keys supply month/year labels and singular/plural forms. Exact multiples of 12 display
in years. If metadata cannot be loaded, the UI shows a general retention message rather than
guessing a duration.

## Manual commands

Supply server-only `DATABASE_URL` in a trusted terminal, then run:

```sh
pnpm db:cleanup --dry-run
pnpm db:cleanup
```

These commands load the persisted policy. To preview a proposed duration without changing policy or
data:

```sh
pnpm db:cleanup --months 2 --dry-run
```

`pnpm db:cleanup --months 2` saves the proposed duration and deletes eligible records in one
transaction. Shortening retention can expire existing links sooner; review the dry run first.

Cleanup still runs only when an administrator invokes it. There is no timer or schedule. Foreign
keys remove an old event's windows, responses and availability with it. API expiry checks operate
before physical cleanup. Because of the month-end rule, an event created on the 29th to 31st can
expire up to three days before cleanup counts it as eligible; cleanup never deletes an event before
its deadline.

Inside Docker, run the compiled command:
`docker compose exec app node dist/node/backend/cleanup.js --dry-run`.

## Release

GitHub's current `Check Whenkin` workflow runs checks, builds and Docker checks; it does not deploy
the hosted website. A push to `main` alone does not publish these changes or migrate the production
database.
