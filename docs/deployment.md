# Deployment

Whenkin runs on a server with Docker Compose. The `web` container sends the website and forwards
`/api` to the `app` container, which only answers API requests. The base `compose.yaml` publishes
`web` (port `APP_PORT`, default 3000) and the database only on `127.0.0.1`; `app` has no host port.

## First start

Create an ignored `.env` file on the server with a strong `DB_PASSWORD` and the public `DOMAIN` (for
example `whenkin.example.org`). Point the server's reverse proxy, which handles HTTPS, at
`127.0.0.1:3000` (or another `APP_PORT`), then start the stack with the production override:

```sh
docker compose -f compose.yaml -f compose.production.yaml up --build -d
```

The override sets `PUBLIC_ORIGIN` from `DOMAIN` and turns on `TRUST_PROXY`, so the app tells
visitors apart by their forwarded address instead of giving everyone the proxy's one write limit (30
per minute). That is only safe if the proxy overwrites the `X-Forwarded-*` headers rather than
passing on what the visitor sent.

## Updating

Back up the database first, check out the new commit, then:

```sh
docker compose -f compose.yaml -f compose.production.yaml build
docker compose -f compose.yaml -f compose.production.yaml run --rm migrate
docker compose -f compose.yaml -f compose.production.yaml up -d app web
```

`migrate` runs `prisma migrate deploy`, which applies only migrations the database has not seen yet.
Afterwards check `docker compose ps` and the logs.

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
