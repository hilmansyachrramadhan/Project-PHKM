<?php

namespace App\Services;

use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class RbacService
{
    public function permissionsFor(User $user, int $tenantId): array
    {
        $cacheKey = $this->cacheKey($user->id, $tenantId);

        return Cache::remember($cacheKey, now()->addMinutes(15), function () use ($user, $tenantId) {
            $role = $user->roleForTenant($tenantId);
            if ($role !== null) {
                return $role->permissions->pluck('name')->values()->all();
            }

            // Platform superadmin fallback if operating cross-tenant without tenant pivot row
            $platformRole = $this->platformSuperadminRole($user);
            if ($platformRole !== null) {
                return $platformRole->permissions->pluck('name')->values()->all();
            }

            return [];
        });
    }

    public function hasPermission(User $user, int $tenantId, string $permission): bool
    {
        return in_array($permission, $this->permissionsFor($user, $tenantId), true);
    }

    public function platformSuperadminRole(User $user): ?Role
    {
        return $user->roles()
            ->where('roles.name', 'platform_superadmin')
            ->with('permissions')
            ->first();
    }

    public function invalidateUser(int $userId, int $tenantId): void
    {
        Cache::forget($this->cacheKey($userId, $tenantId));
    }

    public function invalidateRole(int $roleId): void
    {
        $assignments = DB::table('user_roles')->where('role_id', $roleId)->get(['user_id', 'tenant_id']);
        foreach ($assignments as $row) {
            $this->invalidateUser((int) $row->user_id, (int) $row->tenant_id);
        }
    }

    private function cacheKey(int $userId, int $tenantId): string
    {
        return "rbac_perms:{$userId}:{$tenantId}";
    }
}
