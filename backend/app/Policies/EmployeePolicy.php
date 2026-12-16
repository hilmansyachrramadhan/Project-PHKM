<?php

namespace App\Policies;

use App\Models\Employee;
use App\Models\User;
use App\Services\DataScopeService;
use App\Services\RbacService;
use App\Services\TenantContext;

class EmployeePolicy
{
    public function __construct(
        private DataScopeService $scope,
        private RbacService $rbac,
        private TenantContext $tenantContext,
    ) {}

    public function view(User $user, Employee $employee): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'hr.employee.view')
            && $this->scope->canAccessRecord(
                $user,
                $tenantId,
                $employee->tenant_id,
                $employee->branch_id,
                $employee->department_id,
                $employee->user_id
            );
    }

    public function update(User $user, Employee $employee): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'hr.employee.update')
            && $this->scope->canAccessRecord(
                $user,
                $tenantId,
                $employee->tenant_id,
                $employee->branch_id,
                $employee->department_id,
                $employee->user_id
            );
    }

    public function delete(User $user, Employee $employee): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'hr.employee.delete')
            && $this->scope->canAccessRecord(
                $user,
                $tenantId,
                $employee->tenant_id,
                $employee->branch_id,
                $employee->department_id,
                $employee->user_id
            );
    }
}
