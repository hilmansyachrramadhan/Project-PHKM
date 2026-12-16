<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Models\UserDataScope;
use App\Services\AuditLogger;
use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AdminRbacController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private RbacService $rbac,
        private AuditLogger $audit,
    ) {}

    private function guardAllTenants(Request $request): ?\Illuminate\Http\JsonResponse
    {
        if ($request->boolean('all_tenants') && !$this->tenantContext->isCrossTenantPlatformAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Hanya platform_superadmin yang dapat memuat data seluruh PT.', 403);
        }

        return null;
    }

    public function summary(Request $request)
    {
        if ($err = $this->guardAllTenants($request)) {
            return $err;
        }
        $tenantId = $this->tenantContext->id();
        $allTenants = $request->boolean('all_tenants') || $this->tenantContext->isAllTenantsScope();

        $activeUsers = User::where('status', 'active')
            ->when(!$allTenants, fn ($q) => $q->whereHas('tenants', fn ($tq) => $tq->where('tenants.id', $tenantId)->where('user_tenant_memberships.status', 'active')))
            ->count();

        $usersWithoutRole = DB::table('user_tenant_memberships as m')
            ->leftJoin('user_roles as ur', function ($join) {
                $join->on('ur.user_id', '=', 'm.user_id')->on('ur.tenant_id', '=', 'm.tenant_id');
            })
            ->when(!$allTenants, fn ($q) => $q->where('m.tenant_id', $tenantId))
            ->where('m.status', 'active')
            ->whereNull('ur.id')
            ->count();

        $rolesCount = Role::when(!$allTenants, fn ($q) => $q->where(fn ($rq) => $rq->whereNull('tenant_id')->orWhere('tenant_id', $tenantId)))->count();
        $permissionsCount = Permission::count();
        $tenantCodes = Tenant::pluck('code', 'id');
        $recentLogs = AuditLog::when(!$allTenants, fn ($q) => $q->where('tenant_id', $tenantId))
            ->with('actor:id,name,email')
            ->orderByDesc('id')
            ->limit(8)
            ->get()
            ->map(function (AuditLog $log) use ($tenantCodes) {
                $arr = $log->toArray();
                $arr['tenant_code'] = $tenantCodes[$log->tenant_id] ?? null;
                return $arr;
            });

        return ApiResponse::success([
            'active_users' => $activeUsers,
            'roles_count' => $rolesCount,
            'permissions_count' => $permissionsCount,
            'users_without_role' => $usersWithoutRole,
            'tenants_count' => $allTenants ? Tenant::where('status', 'active')->count() : 1,
            'recent_logs' => $recentLogs,
        ]);
    }

    public function users(Request $request)
    {
        if ($err = $this->guardAllTenants($request)) {
            return $err;
        }
        $tenantId = $this->tenantContext->id();
        $allTenants = $request->boolean('all_tenants') || $this->tenantContext->isAllTenantsScope();

        $users = User::query()
            ->when(!$allTenants, fn ($q) => $q->whereHas('tenants', fn ($tq) => $tq->where('tenants.id', $tenantId)))
            ->with([
                'tenants:id,code,name',
                'roles' => fn ($q) => $allTenants ? $q : $q->wherePivot('tenant_id', $tenantId),
                'dataScopes' => fn ($q) => $allTenants ? $q : $q->where('tenant_id', $tenantId),
            ])
            ->orderBy('id')
            ->limit($allTenants ? 300 : 500)
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'status' => $u->status,
                'last_login_at' => $u->last_login_at,
                'role' => $u->roles->first(),
                'tenant_codes' => $u->tenants->pluck('code')->unique()->values()->all(),
                'data_scopes' => $u->dataScopes,
            ]);

        return ApiResponse::success($users);
    }

    public function storeUser(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'scope_type' => ['required', Rule::in(['tenant', 'branch', 'department', 'assigned'])],
            'scope_id' => ['nullable', 'integer'],
        ]);

        $role = Role::findOrFail($data['role_id']);
        if ($role->name === 'platform_superadmin' && !$this->tenantContext->isCrossTenantPlatformAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Hanya platform_superadmin yang dapat menetapkan role platform.', 403);
        }

        $created = DB::transaction(function () use ($data, $tenantId, $request) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => Hash::make($data['password']),
                'status' => 'active',
            ]);

            DB::table('user_tenant_memberships')->insert([
                'user_id' => $user->id,
                'tenant_id' => $tenantId,
                'status' => 'active',
                'is_default' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('user_roles')->insert([
                'user_id' => $user->id,
                'role_id' => $data['role_id'],
                'tenant_id' => $tenantId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            UserDataScope::create([
                'user_id' => $user->id,
                'tenant_id' => $tenantId,
                'scope_type' => $data['scope_type'],
                'scope_id' => $data['scope_type'] === 'tenant' ? null : $data['scope_id'],
            ]);

            $this->audit->log($tenantId, $request->user()->id, 'admin.user.created', 'user', $user->id, null, [
                'email' => $user->email,
                'role_id' => $data['role_id'],
                'scope_type' => $data['scope_type'],
            ]);

            return $user;
        });

        return ApiResponse::success($created, [], 201);
    }

    public function updateUserAccess(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $target = User::whereHas('tenants', fn ($q) => $q->where('tenants.id', $tenantId))->find($id);
        if (!$target) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Pengguna tidak ditemukan pada tenant ini.', 404);
        }

        $data = $request->validate([
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
            'role_id' => ['sometimes', 'integer', 'exists:roles,id'],
            'scopes' => ['sometimes', 'array'],
            'scopes.*.scope_type' => ['required_with:scopes', Rule::in(['tenant', 'branch', 'department', 'assigned'])],
            'scopes.*.scope_id' => ['nullable', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        if (isset($data['role_id'])) {
            $role = Role::findOrFail($data['role_id']);
            if ($role->name === 'platform_superadmin' && !$this->tenantContext->isCrossTenantPlatformAdmin()) {
                return ApiResponse::error('FORBIDDEN', 'Tidak diizinkan memberikan role platform_superadmin.', 403);
            }
        }

        $before = [
            'status' => $target->status,
            'role_id' => $target->roleForTenant($tenantId)?->id,
            'scopes' => $target->dataScopes()->where('tenant_id', $tenantId)->get(['scope_type', 'scope_id'])->toArray(),
        ];

        DB::transaction(function () use ($target, $data, $tenantId, $request, $before) {
            if (isset($data['status'])) {
                $target->update(['status' => $data['status']]);
                if ($data['status'] !== 'active') {
                    $target->tokens()->delete();
                }
            }

            if (isset($data['role_id'])) {
                DB::table('user_roles')->updateOrInsert(
                    ['user_id' => $target->id, 'tenant_id' => $tenantId],
                    ['role_id' => $data['role_id'], 'updated_at' => now(), 'created_at' => now()]
                );
            }

            if (isset($data['scopes'])) {
                UserDataScope::where('user_id', $target->id)->where('tenant_id', $tenantId)->delete();
                foreach ($data['scopes'] as $sc) {
                    UserDataScope::create([
                        'user_id' => $target->id,
                        'tenant_id' => $tenantId,
                        'scope_type' => $sc['scope_type'],
                        'scope_id' => $sc['scope_type'] === 'tenant' ? null : ($sc['scope_id'] ?? null),
                    ]);
                }
            }

            $this->rbac->invalidateUser($target->id, $tenantId);

            $after = [
                'status' => $target->fresh()->status,
                'role_id' => $target->roleForTenant($tenantId)?->id,
                'scopes' => $target->dataScopes()->where('tenant_id', $tenantId)->get(['scope_type', 'scope_id'])->toArray(),
            ];

            $this->audit->log($tenantId, $request->user()->id, 'admin.user_access.updated', 'user', $target->id, $before, $after, $data['reason'] ?? null);
        });

        return ApiResponse::success(['updated' => true]);
    }

    public function roles()
    {
        $tenantId = $this->tenantContext->id();

        $roles = Role::where(fn ($q) => $q->whereNull('tenant_id')->orWhere('tenant_id', $tenantId))
            ->with(['permissions:id,name,module,resource,action'])
            ->withCount(['users' => fn ($q) => $q->where('user_roles.tenant_id', $tenantId)])
            ->orderBy('id')
            ->get();

        return ApiResponse::success($roles);
    }

    public function permissions()
    {
        return ApiResponse::success(Permission::orderBy('module')->orderBy('name')->get());
    }

    public function updateRolePermissions(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $role = Role::where(fn ($q) => $q->whereNull('tenant_id')->orWhere('tenant_id', $tenantId))->find($id);
        if (!$role) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Role tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'permission_ids' => ['required', 'array'],
            'permission_ids.*' => ['integer', 'exists:permissions,id'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $before = $role->permissions()->pluck('permissions.name')->all();

        DB::transaction(function () use ($role, $data, $tenantId, $request, $before) {
            $role->permissions()->sync($data['permission_ids']);
            $this->rbac->invalidateRole($role->id);
            $after = $role->permissions()->pluck('permissions.name')->all();

            $this->audit->log($tenantId, $request->user()->id, 'admin.role_permissions.updated', 'role', $role->id, ['permissions' => $before], ['permissions' => $after], $data['reason'] ?? null);
        });

        return ApiResponse::success($role->fresh('permissions'));
    }

    public function auditLogs(Request $request)
    {
        if ($err = $this->guardAllTenants($request)) {
            return $err;
        }
        $tenantId = $this->tenantContext->id();
        $allTenants = $request->boolean('all_tenants') || $this->tenantContext->isAllTenantsScope();
        $query = AuditLog::when(!$allTenants, fn ($q) => $q->where('tenant_id', $tenantId))
            ->with('actor:id,name,email');

        if ($request->filled('action')) {
            $query->where('action', 'like', '%'.$request->input('action').'%');
        }
        if ($request->filled('resource_type')) {
            $query->where('resource_type', $request->input('resource_type'));
        }

        $tenantCodes = Tenant::pluck('code', 'id');
        $paginator = $query->orderByDesc('id')->paginate(30);
        $items = collect($paginator->items())->map(function (AuditLog $log) use ($tenantCodes) {
            $arr = $log->toArray();
            $arr['tenant_code'] = $tenantCodes[$log->tenant_id] ?? null;
            return $arr;
        });

        return ApiResponse::success($items, [
            'page' => $paginator->currentPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
        ]);
    }

    public function exportAuditLogs(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $logs = AuditLog::where('tenant_id', $tenantId)->with('actor:id,email')->orderByDesc('id')->limit(500)->get();

        $lines = ['id,created_at,actor_email,action,resource_type,resource_id,reason'];
        foreach ($logs as $log) {
            $lines[] = implode(',', [
                $log->id,
                $log->created_at?->toIso8601String(),
                $log->actor?->email ?? 'system',
                $log->action,
                $log->resource_type,
                $log->resource_id ?? '',
                '"'.str_replace('"', '""', (string) ($log->reason ?? '')).'"',
            ]);
        }

        $this->audit->log($tenantId, $request->user()->id, 'admin.audit.exported', 'audit_log');

        return response(implode("\n", $lines), 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="audit-logs.csv"',
        ]);
    }
}
