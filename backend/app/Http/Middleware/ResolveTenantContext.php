<?php

namespace App\Http\Middleware;

use App\Models\Tenant;
use App\Services\AuditLogger;
use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;

class ResolveTenantContext
{
    public function __construct(
        private TenantContext $tenantContext,
        private RbacService $rbac,
        private AuditLogger $audit,
    ) {}

    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        if (!$user || !$user->isActive()) {
            return ApiResponse::error('UNAUTHENTICATED', 'Akun tidak aktif atau sesi tidak valid.', 401);
        }

        $requestedTenantId = $request->header('X-Tenant-ID');

        if ($requestedTenantId !== null && $requestedTenantId !== '') {
            if (!ctype_digit((string) $requestedTenantId)) {
                return ApiResponse::error('TENANT_CONTEXT_REQUIRED', 'Header X-Tenant-ID tidak valid.', 400);
            }
            $tenant = Tenant::where('id', (int) $requestedTenantId)->where('status', 'active')->first();
        } else {
            $tenant = $user->tenants()
                ->wherePivot('status', 'active')
                ->where('tenants.status', 'active')
                ->orderByDesc('user_tenant_memberships.is_default')
                ->first();
        }

        if (!$tenant) {
            return ApiResponse::error('TENANT_CONTEXT_REQUIRED', 'Konteks perusahaan/tenant tidak ditemukan.', 403);
        }

        $hasMembership = $user->tenants()
            ->whereKey($tenant->id)
            ->wherePivot('status', 'active')
            ->exists();

        $wantsAllTenants = $request->header('X-Tenant-Scope') === 'all' || $request->boolean('all_tenants');
        $platformRole = $this->rbac->platformSuperadminRole($user);

        if ($wantsAllTenants && $platformRole === null) {
            return ApiResponse::error('FORBIDDEN', 'Hanya platform_superadmin yang dapat mengakses cakupan Semua PT.', 403);
        }

        if ($hasMembership) {
            $role = $user->roleForTenant($tenant->id);
            $isPlatform = $role?->name === 'platform_superadmin' || $platformRole !== null;
            $this->tenantContext->set($tenant, $role, $isPlatform, $isPlatform && $wantsAllTenants);

            return $next($request);
        }

        if ($platformRole !== null) {
            $this->tenantContext->set($tenant, $platformRole, true, $wantsAllTenants);
            $this->audit->log(
                $tenant->id,
                $user->id,
                'cross_tenant.access',
                'tenant',
                $tenant->id,
                null,
                ['method' => $request->method(), 'path' => $request->path()],
                'Akses administratif lintas tenant oleh platform_superadmin'
            );

            return $next($request);
        }

        return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki keanggotaan aktif pada perusahaan ini.', 403);
    }
}
