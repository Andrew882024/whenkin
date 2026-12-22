# Deployment

Whenkin runs on a server with Docker Compose. The base `compose.yaml` publishes the app and database
only on `127.0.0.1`.

## First start

Create an ignored `.env` file on the server with a strong `DB_PASSWORD`.

**If nothing else on the server uses ports 80 and 443**, add `DOMAIN` (for example
`whenkin.example.org`) to `.env` and start the app together with the included Caddy proxy. Caddy
gets the HTTPS certificate automatically, and the override sets `PUBLIC_ORIGIN` and `TRUST_PROXY`
from it:

```sh
docker compose -f compose.yaml -f compose.production.yaml up --build -d
```

**If the server already has a reverse proxy**, set `PUBLIC_ORIGIN` to the public URL (for example
`https://whenkin.example.org`), start only the base stack, and point the proxy at `127.0.0.1:3000`
(or another `APP_PORT`):

```sh
docker compose up --build -d
```

The base `compose.yaml` does not pass `TRUST_PROXY` to the app, so behind your own proxy every
visitor looks like the proxy's address and all of them share one write limit (30 per minute). To
avoid that, pass `TRUST_PROXY: "true"` to the `app` service, but only if the proxy overwrites the
`X-Forwarded-*` headers.

## Updating

Back up the database first, check out the new commit, then:

```sh
docker compose build
docker compose run --rm migrate
docker compose up -d app
```

`migrate` runs `prisma migrate deploy`, which applies only migrations the database has not seen yet.
Afterwards check `docker compose ps` and the logs.

## Cleanup

Old events are deleted only when you run cleanup. Inside the container:

```sh
docker compose exec app node dist/node/backend/cleanup.js --dry-run   # count only
docker compose exec app node dist/node/backend/cleanup.js             # delete
```

## Backups

A Docker volume survives container rebuilds but not the loss of the server's disk, so keep copies
elsewhere. To create a dump and copy it out of the container:

```sh
docker compose exec -T db pg_dump -U whenkin -d whenkin -Fc -f /tmp/whenkin.dump
docker compose cp db:/tmp/whenkin.dump ./whenkin.dump
```

To test a backup, restore it into a new, separate database, never over the live one:

```sh
docker compose exec -T db createdb -U whenkin whenkin_restore_check
docker compose cp ./whenkin.dump db:/tmp/whenkin_restore_check.dump
docker compose exec -T db pg_restore -U whenkin -d whenkin_restore_check --no-owner \
  /tmp/whenkin_restore_check.dump
```

Never commit a dump.
