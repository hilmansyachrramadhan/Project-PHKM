<?php

namespace App\Policies;

use App\Models\Payslip;
use App\Models\User;
use App\Services\DataScopeService;
use App\Services\RbacService;
use App\Services\TenantContext;

class PayslipPolicy
{
    public function __construct(
        private DataScopeService $scope,
        private RbacService $rbac,
        private TenantContext $tenantContext,
    ) {}

    public function view(User $user, Payslip $payslip): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        if ($this->tenantContext->isAllTenantsScope()) {
            return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view')
                && in_array($payslip->tenant_id, $this->scope->activeTenantIds(), true);
        }

        if ($payslip->tenant_id !== $tenantId) {
            return false;
        }

        $employee = $payslip->employee;
        if ($employee && $employee->user_id === $user->id) {
            return true;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view')
            && $this->scope->canAccessRecord(
                $user,
                $tenantId,
                $payslip->tenant_id,
                $employee?->branch_id,
                $employee?->department_id,
                $employee?->user_id
            );
    }
}
