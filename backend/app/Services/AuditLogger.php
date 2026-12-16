<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Support\ApiResponse;

class AuditLogger
{
    private const REDACTED_KEYS = [
        'password',
        'password_confirmation',
        'token',
        'access_token',
        'secret',
        'credential',
        'remember_token',
        'api_key',
    ];

    public function log(
        ?int $tenantId,
        ?int $actorUserId,
        string $action,
        string $resourceType,
        string|int|null $resourceId = null,
        ?array $beforeData = null,
        ?array $afterData = null,
        ?string $reason = null,
    ): AuditLog {
        return AuditLog::create([
            'tenant_id' => $tenantId,
            'actor_user_id' => $actorUserId,
            'action' => $action,
            'resource_type' => $resourceType,
            'resource_id' => $resourceId !== null ? (string) $resourceId : null,
            'before_data' => $beforeData !== null ? $this->redact($beforeData) : null,
            'after_data' => $afterData !== null ? $this->redact($afterData) : null,
            'reason' => $reason,
            'request_id' => ApiResponse::requestId(),
            'ip_address' => request()?->ip(),
            'user_agent' => request()?->userAgent(),
        ]);
    }

    public function redact(array $data): array
    {
        $cleaned = [];
        foreach ($data as $key => $value) {
            if (in_array(strtolower((string) $key), self::REDACTED_KEYS, true)) {
                $cleaned[$key] = '[REDACTED]';
            } elseif (is_array($value)) {
                $cleaned[$key] = $this->redact($value);
            } else {
                $cleaned[$key] = $value;
            }
        }

        return $cleaned;
    }
}
