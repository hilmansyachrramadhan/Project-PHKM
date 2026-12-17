FROM php:8.3-cli-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    unzip \
    curl \
    libpq-dev \
    libsqlite3-dev \
    libzip-dev \
    python3 \
    python3-venv \
    python3-pip \
    && docker-php-ext-install pdo pdo_pgsql pdo_sqlite bcmath zip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app

COPY backend/composer.json backend/composer.lock /app/backend/
RUN composer install --working-dir=/app/backend --no-dev --optimize-autoloader --no-interaction --no-scripts

COPY data-science-engine/requirements.txt /app/ds/requirements.txt
RUN python3 -m venv /app/ds/.venv \
    && /app/ds/.venv/bin/pip install --no-cache-dir --upgrade pip \
    && /app/ds/.venv/bin/pip install --no-cache-dir -r /app/ds/requirements.txt

COPY backend /app/backend
COPY data-science-engine/app /app/ds/app
COPY deploy/hf-start.sh /app/hf-start.sh

RUN composer dump-autoload --working-dir=/app/backend --optimize --no-dev \
    && chmod +x /app/hf-start.sh \
    && useradd -m -u 1000 user \
    && mkdir -p /app/backend/storage/logs /app/backend/storage/framework/cache /app/backend/storage/framework/sessions /app/backend/storage/framework/views /app/backend/bootstrap/cache \
    && chown -R user:user /app

USER user

EXPOSE 7860
CMD ["/app/hf-start.sh"]
