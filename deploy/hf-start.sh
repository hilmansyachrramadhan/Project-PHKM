#!/usr/bin/env bash
set -euo pipefail

export APP_ENV="${APP_ENV:-production}"
export APP_DEBUG="${APP_DEBUG:-false}"
export LOG_CHANNEL="${LOG_CHANNEL:-stderr}"
export DB_CONNECTION="${DB_CONNECTION:-pgsql}"
export DB_SSLMODE="${DB_SSLMODE:-require}"
export SESSION_DRIVER="${SESSION_DRIVER:-database}"
export CACHE_STORE="${CACHE_STORE:-database}"
export QUEUE_CONNECTION="${QUEUE_CONNECTION:-database}"
export WF360_DS_URL="${WF360_DS_URL:-http://127.0.0.1:8002}"
export WF360_DS_SERVICE_TOKEN="${WF360_DS_SERVICE_TOKEN:-wf360-internal-ds-token-prod}"

if [ "${DB_CONNECTION}" = "sqlite" ]; then
  DB_PATH="${DB_DATABASE:-/app/backend/database/database.sqlite}"
  mkdir -p "$(dirname "$DB_PATH")"
  touch "$DB_PATH"
fi

# Start Python Data Science FastAPI locally inside container
(
  cd /app/ds
  exec /app/ds/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8002
) &

for _ in $(seq 1 20); do
  if curl -sf http://127.0.0.1:8002/health >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

cd /app/backend

if [ -z "${APP_KEY:-}" ]; then
  export APP_KEY
  APP_KEY="$(php artisan key:generate --show)"
fi

php artisan migrate --force --no-interaction

USER_COUNT="$(php -r "require 'vendor/autoload.php'; \$app = require 'bootstrap/app.php'; \$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\User::count();")"
if [ "${USER_COUNT:-0}" = "0" ]; then
  php artisan db:seed --force --no-interaction
fi

TENANT_COUNT="$(php -r "require 'vendor/autoload.php'; \$app = require 'bootstrap/app.php'; \$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\Tenant::count();")"
if [ "${TENANT_COUNT:-0}" -le "2" ]; then
  php artisan workforce:seed-tenants --enrich-samudra --no-interaction
fi

php artisan config:cache
php artisan route:cache

exec php artisan serve --host=0.0.0.0 --port="${PORT:-7860}"
