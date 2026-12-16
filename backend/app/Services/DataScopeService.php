<?php

namespace App\Services;

use App\Models\User;
use App\Models\UserDataScope;
use Illuminate\Database\Eloquent\Builder;

class DataScopeService
{
    public function applyScope(
        Builder $query,
        User $user,
        int $tenantId,
        string $tablePrefix = '',
        string $branchColumn = 'branch_id',
        ?string $departmentColumn = 'department_id',
        ?string $assignedUserColumn = 'user_id',
    ): Builder {
        $prefix = $tablePrefix !== '' ? $tablePrefix.'.' : '';
        $query->where($prefix.'tenant_id', $tenantId);

        $scopes = $this->scopesFor($user, $tenantId);
        if ($scopes->isEmpty()) {
            return $query->whereRaw('1 = 0');
        }

        if ($scopes->contains('scope_type', 'tenant')) {
            return $query;
        }

        $branchIds = $scopes->where('scope_type', 'branch')->pluck('scope_id')->filter()->values();
        $departmentIds = $scopes->where('scope_type', 'department')->pluck('scope_id')->filter()->values();
        $hasAssigned = $scopes->contains('scope_type', 'assigned');

        return $query->where(function (Builder $builder) use (
            $prefix,
            $branchColumn,
            $departmentColumn,
            $assignedUserColumn,
            $branchIds,
            $departmentIds,
            $hasAssigned,
            $user
        ) {
            $applied = false;
            if ($branchIds->isNotEmpty()) {
                $builder->whereIn($prefix.$branchColumn, $branchIds);
                $applied = true;
            }
            if ($departmentColumn !== null && $departmentIds->isNotEmpty()) {
                $method = $applied ? 'orWhereIn' : 'whereIn';
                $builder->{$method}($prefix.$departmentColumn, $departmentIds);
                $applied = true;
            }
            if ($assignedUserColumn !== null && $hasAssigned) {
                $method = $applied ? 'orWhere' : 'where';
                $builder->{$method}($prefix.$assignedUserColumn, $user->id);
                $applied = true;
            }
            if (!$applied) {
                $builder->whereRaw('1 = 0');
            }
        });
    }

    public function canAccessRecord(
        User $user,
        int $tenantId,
        int $recordTenantId,
        ?int $branchId = null,
        ?int $departmentId = null,
        ?int $ownerUserId = null,
    ): bool {
        if ($recordTenantId !== $tenantId) {
            return false;
        }

        $scopes = $this->scopesFor($user, $tenantId);
        if ($scopes->isEmpty()) {
            return false;
        }
        if ($scopes->contains('scope_type', 'tenant')) {
            return true;
        }
        if ($branchId !== null && $scopes->where('scope_type', 'branch')->pluck('scope_id')->contains($branchId)) {
            return true;
        }
        if ($departmentId !== null && $scopes->where('scope_type', 'department')->pluck('scope_id')->contains($departmentId)) {
            return true;
        }
        if ($ownerUserId !== null && $scopes->contains('scope_type', 'assigned') && $ownerUserId === $user->id) {
            return true;
        }

        return false;
    }

    public function scopesFor(User $user, int $tenantId)
    {
        if (app(TenantContext::class)->isCrossTenantPlatformAdmin()) {
            return collect([(object) ['scope_type' => 'tenant', 'scope_id' => null]]);
        }

        return UserDataScope::query()
            ->where('user_id', $user->id)
            ->where('tenant_id', $tenantId)
            ->get();
    }
}
