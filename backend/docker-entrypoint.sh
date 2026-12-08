#!/bin/sh
set -e

echo "Waiting for PostgreSQL at ${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432} ..."
python - <<'PY'
import os, sys, time
import psycopg
dsn = dict(
    host=os.getenv("POSTGRES_HOST", "db"), port=os.getenv("POSTGRES_PORT", "5432"),
    dbname=os.getenv("POSTGRES_DB"), user=os.getenv("POSTGRES_USER"), password=os.getenv("POSTGRES_PASSWORD"),
    connect_timeout=3,
)
for _ in range(40):
    try:
        psycopg.connect(**dsn).close()
        sys.exit(0)
    except Exception as exc:
        print("  not ready:", str(exc).strip().splitlines()[-1])
        time.sleep(2)
sys.exit("PostgreSQL did not become ready")
PY

if [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
  python manage.py migrate --noinput
  python manage.py collectstatic --noinput
  if [ -n "${DJANGO_SUPERUSER_USERNAME:-}" ] && [ -n "${DJANGO_SUPERUSER_PASSWORD:-}" ]; then
    python manage.py createsuperuser --noinput \
      --email "${DJANGO_SUPERUSER_EMAIL:-admin@example.com}" 2>/dev/null \
      && echo "Created superuser ${DJANGO_SUPERUSER_USERNAME}" \
      || echo "Superuser already exists (or could not be created); skipping."
  fi
fi

exec "$@"
