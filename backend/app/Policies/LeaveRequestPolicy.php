<?php

namespace App\Policies;

use App\Models\LeaveRequest;
use App\Models\User;
use App\Services\DataScopeService;
use App\Services\RbacService;
use App\Services\TenantContext;

class LeaveRequestPolicy
{
    public function __construct(
        private DataScopeService $scope,
        private RbacService $rbac,
        private TenantContext $tenantContext,
    ) {}

    public function view(User $user, LeaveRequest $leaveRequest): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'hr.leave.view')
            && $this->scope->canAccessRecord(
                $user,
                $tenantId,
                $leaveRequest->tenant_id,
                $leaveRequest->branch_id,
                $leaveRequest->department_id,
                $leaveRequest->employee?->user_id
            );
    }

    public function approve(User $user, LeaveRequest $leaveRequest): bool
    {
        $tenantId = $this->tenantContext->id();
        if (!$tenantId) {
            return false;
        }

        // Prevent self-approval if requester is linked to user
        if ($leaveRequest->employee?->user_id === $user->id) {
            return false;
        }

        return $this->rbac->hasPermission($user, $tenantId, 'hr.leave.approve')
            && $this->scope->canAccessRecord(
                $user,
                $tenantId,
                $leaveRequest->tenant_id,
                $leaveRequest->branch_id,
                $leaveRequest->department_id,
                null
            );
    }
}
