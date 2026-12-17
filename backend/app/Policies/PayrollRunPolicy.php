<?php

namespace App\Policies;

use App\Models\PayrollRun;
use App\Models\User;
use App\Services\DataScopeService;
use App\Services\RbacService;
use App\Services\TenantContext;

class PayrollRunPolicy
{
    public function __construct(
        private DataScopeService $scope,
        private RbacService $rbac,
        private TenantContext $tenantContext,
    ) {}

    public function view(User $user, PayrollRun $run): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        if ($this->tenantContext->isAllTenantsScope()) {
            return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view')
                && in_array($run->tenant_id, $this->scope->activeTenantIds(), true);
        }

        return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view')
            && $this->scope->canAccessRecord($user, $tenantId, $run->tenant_id, $run->branch_id);
    }

    public function calculate(User $user, PayrollRun $run): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId || $run->status === 'paid') {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.calculate')
            && $this->scope->canAccessRecord($user, $tenantId, $run->tenant_id, $run->branch_id);
    }

    public function approve(User $user, PayrollRun $run): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        // Separation of Duties: calculator/preparer cannot self-approve
        if ($run->calculated_by_user_id === $user->id || $run->prepared_by_user_id === $user->id) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.approve')
            && $this->scope->canAccessRecord($user, $tenantId, $run->tenant_id, $run->branch_id);
    }

    public function pay(User $user, PayrollRun $run): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.pay')
            && $this->scope->canAccessRecord($user, $tenantId, $run->tenant_id, $run->branch_id);
    }
}
