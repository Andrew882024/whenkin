#!/bin/sh
# Runs every Whenkin test: the API tests, the frontend page tests and the end-to-end tests.
#
# Test data never touches your real database. This script starts a throwaway PostgreSQL
# container that keeps its data in memory only, points every test at it, and deletes the
# container when the tests finish. Nothing is left on disk.
#
# Usage (needs Docker running):
#   ./run-tests.sh              all three parts
#   ./run-tests.sh api          only the API tests (or: pages, e2e; several are allowed)
# A failing test does not stop the others; the summary at the end lists each part's result.

cd "$(dirname "$0")" || exit 1

CONTAINER=whenkin-test-db

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1
}
trap cleanup EXIT INT TERM

cleanup
echo "Starting a throwaway test database..."
docker run -d --name "$CONTAINER" \
  -e POSTGRES_USER=whenkin -e POSTGRES_PASSWORD=whenkin_test_only -e POSTGRES_DB=whenkin_test \
  --tmpfs /var/lib/postgresql/data -p 127.0.0.1::5432 postgres:17-alpine >/dev/null || exit 1
# Docker picked a free port on this machine; read it back.
PORT=$(docker port "$CONTAINER" 5432/tcp | head -n 1 | sed 's/.*://')
export TEST_DATABASE_URL="postgresql://whenkin:whenkin_test_only@127.0.0.1:$PORT/whenkin_test"
until docker exec "$CONTAINER" pg_isready -U whenkin -d whenkin_test >/dev/null 2>&1; do
  sleep 0.5
done
# The server only accepts connections once its startup script has finished; wait for that too.
until docker exec "$CONTAINER" psql -U whenkin -d whenkin_test -c 'select 1' >/dev/null 2>&1; do
  sleep 0.5
done

echo "Creating the tables..."
DATABASE_URL="$TEST_DATABASE_URL" node_modules/.bin/prisma migrate deploy \
  --config App/backend/db/prisma.config.ts >/dev/null || exit 1

PARTS=${*:-api pages e2e}
status=0
summary=""
for part in $PARTS; do
  echo
  case $part in
    api)
      echo "=== API tests (App/backend/api/*.test.ts) ==="
      node_modules/.bin/vitest run --project api ;;
    pages)
      echo "=== Frontend page tests (App/frontend/**/*.test.tsx) ==="
      node_modules/.bin/vitest run --project pages ;;
    e2e)
      echo "=== End-to-end tests (App/e2e/*.spec.ts) ==="
      node_modules/.bin/playwright test ;;
    *)
      echo "Unknown part: $part (use api, pages or e2e)"
      false ;;
  esac
  if [ $? -eq 0 ]; then
    summary="$summary\n  $part: passed"
  else
    summary="$summary\n  $part: FAILED (details above)"
    status=1
  fi
done

echo
printf "=== Summary ===%b\n" "$summary"
exit $status
