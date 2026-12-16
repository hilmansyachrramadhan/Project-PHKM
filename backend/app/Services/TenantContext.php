<?php

namespace App\Services;

use App\Models\Role;
use App\Models\Tenant;

class TenantContext
{
    private ?Tenant $tenant = null;
    private ?Role $role = null;
    private bool $isCrossTenantPlatformAdmin = false;
    private bool $allTenantsScope = false;

    public function set(Tenant $tenant, ?Role $role, bool $isCrossTenantPlatformAdmin = false, bool $allTenantsScope = false): void
    {
        $this->tenant = $tenant;
        $this->role = $role;
        $this->isCrossTenantPlatformAdmin = $isCrossTenantPlatformAdmin;
        $this->allTenantsScope = $isCrossTenantPlatformAdmin && $allTenantsScope;
    }

    public function setAllTenantsScope(bool $enabled): void
    {
        $this->allTenantsScope = $this->isCrossTenantPlatformAdmin && $enabled;
    }

    public function tenant(): ?Tenant
    {
        return $this->tenant;
    }

    public function id(): ?int
    {
        return $this->tenant?->id;
    }

    public function role(): ?Role
    {
        return $this->role;
    }

    public function isCrossTenantPlatformAdmin(): bool
    {
        return $this->isCrossTenantPlatformAdmin;
    }

    public function isAllTenantsScope(): bool
    {
        return $this->isCrossTenantPlatformAdmin && $this->allTenantsScope;
    }
}
