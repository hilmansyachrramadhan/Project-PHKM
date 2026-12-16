FROM php:8.3-cli-alpine

RUN apk add --no-cache git unzip libpq-dev sqlite-dev libzip-dev bash \
    && docker-php-ext-install pdo pdo_pgsql pdo_mysql pdo_sqlite bcmath zip

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --optimize-autoloader --no-interaction --no-scripts

COPY . .
RUN composer dump-autoload --optimize --no-dev \
    && chmod +x /app/start.sh \
    && mkdir -p /app/storage/logs /app/storage/framework/cache /app/storage/framework/sessions /app/storage/framework/views /app/bootstrap/cache

EXPOSE 8000
CMD ["/app/start.sh"]
