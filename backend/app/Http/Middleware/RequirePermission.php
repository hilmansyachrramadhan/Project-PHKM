<?php

namespace App\Http\Middleware;

use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;

class RequirePermission
{
    public function __construct(
        private TenantContext $tenantContext,
        private RbacService $rbac,
    ) {}

    public function handle(Request $request, Closure $next, string $permission)
    {
        $user = $request->user();
        $tenantId = $this->tenantContext->id();

        if (!$user || !$user->isActive()) {
            return ApiResponse::error('UNAUTHENTICATED', 'Autentikasi diperlukan.', 401);
        }

        if (!$tenantId) {
            return ApiResponse::error('TENANT_CONTEXT_REQUIRED', 'Tenant aktif tidak ditemukan.', 403);
        }

        if (!$this->rbac->hasPermission($user, $tenantId, $permission)) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Anda tidak memiliki izin untuk melakukan tindakan ini.',
                403
            );
        }

        return $next($request);
    }
}
