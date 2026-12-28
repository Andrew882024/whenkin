# Whenkin

Whenkin helps a group find a time to meet.

## Develop locally

Needs Node.js 22.13+, pnpm and a PostgreSQL database. Copy `.env.example` to `.env`, set
`DATABASE_URL` to the database, then:

```sh
pnpm install
pnpm db:migrate
pnpm dev
```

Open <http://localhost:5173>.

## Code

```text
App/frontend/   React app
App/backend/    Express API and Prisma database
```
