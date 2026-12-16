<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function __construct(
        private AuditLogger $audit,
        private RbacService $rbac,
        private TenantContext $tenantContext,
    ) {}

    public function login(Request $request)
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $credentials['email'])->first();

        if (!$user || !Hash::check($credentials['password'], $user->password)) {
            $this->audit->log(null, $user?->id, 'auth.login.failed', 'user', $user?->id, null, ['email' => $credentials['email']]);

            return ApiResponse::error('UNAUTHENTICATED', 'Email atau kata sandi tidak valid.', 401);
        }

        if (!$user->isActive()) {
            $this->audit->log(null, $user->id, 'auth.login.blocked_inactive', 'user', $user->id);

            return ApiResponse::error('UNAUTHENTICATED', 'Akun pengguna tidak aktif.', 401);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken('workforce360-spa')->plainTextToken;

        $tenants = $this->availableTenants($user);
        $activeTenant = $tenants->first();

        $this->audit->log($activeTenant?->id, $user->id, 'auth.login.success', 'user', $user->id);

        return ApiResponse::success([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
            ],
            'tenants' => $tenants,
            'active_tenant' => $activeTenant,
            'context' => $activeTenant ? $this->buildContextPayload($user, $activeTenant->id) : null,
        ]);
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        $tenantId = $user->tenants()->wherePivot('status', 'active')->value('tenants.id');
        $user->currentAccessToken()?->delete();

        $this->audit->log($tenantId, $user->id, 'auth.logout', 'user', $user->id);

        return ApiResponse::success(['logged_out' => true]);
    }

    public function me(Request $request)
    {
        $user = $request->user();
        $tenant = $this->tenantContext->tenant();

        return ApiResponse::success([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
                'last_login_at' => $user->last_login_at,
            ],
            'tenants' => $this->availableTenants($user),
            'active_tenant' => $tenant,
            'context' => $this->buildContextPayload($user, $tenant->id),
        ]);
    }

    public function switchTenant(Request $request)
    {
        $data = $request->validate([
            'tenant_id' => ['required', 'integer'],
        ]);

        $user = $request->user();
        $tenant = $this->availableTenants($user)->firstWhere('id', (int) $data['tenant_id']);

        if (!$tenant) {
            return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki akses ke tenant tersebut.', 403);
        }

        $this->audit->log($tenant->id, $user->id, 'tenant.switch', 'tenant', $tenant->id);

        return ApiResponse::success([
            'active_tenant' => $tenant,
            'context' => $this->buildContextPayload($user, $tenant->id),
        ]);
    }

    private function availableTenants(User $user)
    {
        if ($this->rbac->platformSuperadminRole($user) !== null) {
            return \App\Models\Tenant::where('status', 'active')->orderBy('id')->get();
        }

        return $user->tenants()
            ->wherePivot('status', 'active')
            ->where('tenants.status', 'active')
            ->orderByDesc('user_tenant_memberships.is_default')
            ->get();
    }

    private function buildContextPayload(User $user, int $tenantId): array
    {
        $role = $user->roleForTenant($tenantId) ?? $this->rbac->platformSuperadminRole($user);
        $scopes = $user->dataScopes()->where('tenant_id', $tenantId)->get(['scope_type', 'scope_id']);

        return [
            'tenant_id' => $tenantId,
            'role' => $role ? [
                'id' => $role->id,
                'name' => $role->name,
                'display_name' => $role->display_name,
            ] : null,
            'permissions' => $this->rbac->permissionsFor($user, $tenantId),
            'data_scopes' => $scopes,
        ];
    }
}
