<?php

namespace App\Services;

use App\Models\Tenant;
use App\Models\User;
use App\Models\UserDataScope;
use Illuminate\Database\Eloquent\Builder;

class DataScopeService
{
    /** Returns active tenant IDs for consolidated cross-tenant platform views. */
    public function activeTenantIds(): array
    {
        return Tenant::where('status', 'active')->pluck('id')->all();
    }

    /** Applies single-tenant RBAC data scope, or active-tenant filter when platform all-tenants mode is enabled. */
    public function applyReadContextScope(
        Builder $query,
        User $user,
        TenantContext $ctx,
        string $tablePrefix = '',
        string $branchColumn = 'branch_id',
        ?string $departmentColumn = 'department_id',
        ?string $assignedUserColumn = 'user_id',
    ): Builder {
        if ($ctx->isAllTenantsScope()) {
            $prefix = $tablePrefix !== '' ? $tablePrefix.'.' : '';
            return $query->whereIn($prefix.'tenant_id', $this->activeTenantIds());
        }

        return $this->applyScope($query, $user, (int) $ctx->id(), $tablePrefix, $branchColumn, $departmentColumn, $assignedUserColumn);
    }

    /** Filters an Eloquent query by active tenant ID or all active tenants in cross-tenant mode. */
    public function applyTenantOrAllFilter(Builder $query, TenantContext $ctx, string $column = 'tenant_id'): Builder
    {
        if ($ctx->isAllTenantsScope()) {
            return $query->whereIn($column, $this->activeTenantIds());
        }

        return $query->where($column, (int) $ctx->id());
    }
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
