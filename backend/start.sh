#!/usr/bin/env bash
set -euo pipefail

cd /app

if [ "${DB_CONNECTION:-sqlite}" = "sqlite" ]; then
  DB_PATH="${DB_DATABASE:-/app/database/database.sqlite}"
  mkdir -p "$(dirname "$DB_PATH")"
  touch "$DB_PATH"
fi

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

if [ "${WF360_IMPORT_MASTER_ON_BOOT:-false}" = "true" ] && [ -d "${WF360_MASTER_DATASET_PATH:-../workforce360_dummy_dataset}" ]; then
  EMP_COUNT="$(php -r "require 'vendor/autoload.php'; \$app = require 'bootstrap/app.php'; \$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\Employee::count();")"
  if [ "${EMP_COUNT:-0}" -lt 100 ]; then
    php artisan wf360:import-master-dataset --path="${WF360_MASTER_DATASET_PATH:-../workforce360_dummy_dataset}" --no-interaction
  fi
fi

php artisan config:cache
php artisan route:cache

exec php artisan serve --host=0.0.0.0 --port="${PORT:-8000}"
