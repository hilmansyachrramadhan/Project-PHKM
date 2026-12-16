<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\PayrollRun;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RbacAndPayrollSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_unauthenticated_and_inactive_users_receive_401(): void
    {
        $this->getJson('/api/v1/employees')->assertStatus(401);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'nonaktif@nusantara.co.id',
            'password' => 'password123',
        ])->assertStatus(401);

        $inactive = User::where('email', 'nonaktif@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($inactive);
        $this->getJson('/api/v1/employees')->assertStatus(401);
    }

    public function test_hr_branch_scope_and_anti_idor_and_role_boundaries(): void
    {
        $hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($hrJkt);

        // HR Jakarta sees only Jakarta & Cikarang employees (Rina & Dewi), NOT Bandung (Budi) or Tenant 2 (Fajar)
        $res = $this->getJson('/api/v1/employees')->assertStatus(200);
        $names = collect($res->json('data'))->pluck('full_name')->all();
        $this->assertContains('Rina Wijaya', $names);
        $this->assertContains('Dewi Lestari', $names);
        $this->assertNotContains('Budi Santoso', $names);
        $this->assertNotContains('Fajar Pratama (Samudra)', $names);

        // Anti-IDOR: direct access to Bandung employee returns 404
        $bandungEmp = Employee::where('full_name', 'Budi Santoso')->firstOrFail();
        $this->getJson("/api/v1/employees/{$bandungEmp->id}")->assertStatus(404);
        $this->patchJson("/api/v1/employees/{$bandungEmp->id}", ['full_name' => 'Hack'])->assertStatus(404);

        // HR cannot access payroll payment or admin RBAC endpoints
        $decRun = PayrollRun::where('run_number', 'PR-202612-001')->firstOrFail();
        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/payments", ['idempotency_key' => 'K1'])->assertStatus(403);
        $this->getJson('/api/v1/admin/roles')->assertStatus(403);

        // HR cannot ask AI Analyst about payroll without finance.payroll.view
        $this->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana biaya payroll bulan ini?'])->assertStatus(403);
    }

    public function test_cross_tenant_isolation_for_tenant_admin_vs_platform_admin(): void
    {
        $tenant2 = Tenant::where('code', 'SAMUDRA')->firstOrFail();

        $tenantAdmin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($tenantAdmin);
        $this->withHeader('X-Tenant-ID', (string) $tenant2->id)
            ->getJson('/api/v1/employees')
            ->assertStatus(403);

        $platformAdmin = User::where('email', 'platform@workforce360.id')->firstOrFail();
        Sanctum::actingAs($platformAdmin);
        $res = $this->withHeader('X-Tenant-ID', (string) $tenant2->id)
            ->getJson('/api/v1/employees')
            ->assertStatus(200);

        $this->assertContains('Fajar Pratama (Samudra)', collect($res->json('data'))->pluck('full_name')->all());
        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $tenant2->id,
            'actor_user_id' => $platformAdmin->id,
            'action' => 'cross_tenant.access',
        ]);
    }

    public function test_finance_restrictions_and_payroll_separation_of_duties(): void
    {
        $fin1 = User::where('email', 'finance@nusantara.co.id')->firstOrFail();
        $fin2 = User::where('email', 'finance.approver@nusantara.co.id')->firstOrFail();
        $decRun = PayrollRun::where('run_number', 'PR-202612-001')->firstOrFail();

        // Finance 1 cannot modify employees or manage roles
        Sanctum::actingAs($fin1);
        $this->postJson('/api/v1/employees', [
            'employee_number' => 'EMP-X',
            'full_name' => 'Test',
            'email' => 'x@nusantara.co.id',
            'branch_id' => 1,
            'department_id' => 1,
            'employment_type' => 'permanent',
            'work_pattern' => 'fixed',
            'joined_at' => '2026-12-01',
        ])->assertStatus(403);
        $this->getJson('/api/v1/admin/users')->assertStatus(403);

        // Separation of Duties: fin1 calculated PR-202612-001, so fin1 CANNOT self-approve
        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/approve")->assertStatus(403);

        // Cannot pay before approved
        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/payments", ['idempotency_key' => 'PAY-KEY-1'])
            ->assertStatus(409);

        // Finance 2 CAN approve & pay
        Sanctum::actingAs($fin2);
        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/approve")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/payments", ['idempotency_key' => 'PAY-KEY-1'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'paid');

        // Paid payroll cannot be recalculated
        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/calculate")->assertStatus(409);

        // Duplicate payment with different key is rejected
        $this->postJson("/api/v1/payroll/runs/{$decRun->id}/payments", ['idempotency_key' => 'PAY-KEY-2'])
            ->assertStatus(409);
    }

    public function test_role_permission_update_invalidates_cache_and_writes_audit_log(): void
    {
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        $hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        $hrRole = Role::where('name', 'hr')->firstOrFail();
        $payrollViewPerm = Permission::where('name', 'finance.payroll.view')->firstOrFail();

        // Initially HR Jakarta lacks finance.payroll.view
        Sanctum::actingAs($hrJkt);
        $this->getJson('/api/v1/payroll/runs')->assertStatus(403);

        // Superadmin grants finance.payroll.view to HR role
        Sanctum::actingAs($admin);
        $newIds = $hrRole->permissions()->pluck('permissions.id')->push($payrollViewPerm->id)->unique()->values()->all();
        $this->patchJson("/api/v1/admin/roles/{$hrRole->id}/permissions", [
            'permission_ids' => $newIds,
            'reason' => 'Uji invalidasi cache RBAC',
        ])->assertStatus(200);

        $this->assertTrue(
            AuditLog::where('action', 'admin.role_permissions.updated')
                ->where('resource_id', (string) $hrRole->id)
                ->exists()
        );

        // Immediately reflected for HR Jakarta (cache invalidated)
        Sanctum::actingAs($hrJkt);
        $this->getJson('/api/v1/payroll/runs')->assertStatus(200);
    }

    public function test_organization_branch_scope_exports_financial_reports_and_ds_bridge(): void
    {
        $hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        $fin1 = User::where('email', 'finance@nusantara.co.id')->firstOrFail();
        $decRun = PayrollRun::where('run_number', 'PR-202612-001')->firstOrFail();
        $bandungEmp = Employee::where('full_name', 'Budi Santoso')->firstOrFail();

        // HR Jakarta sees only Jakarta & Cikarang branches in organization/units, NOT Bandung
        Sanctum::actingAs($hrJkt);
        $orgRes = $this->getJson('/api/v1/organization/units')->assertStatus(200);
        $branchNames = collect($orgRes->json('data.branches'))->pluck('name')->all();
        $this->assertContains('Jakarta HQ', $branchNames);
        $this->assertNotContains('Cabang Bandung', $branchNames);

        // HR cannot archive Bandung employee (anti-IDOR 404) or export payroll (403) or view financial-reports (403)
        $this->deleteJson("/api/v1/employees/{$bandungEmp->id}")->assertStatus(404);
        $this->get("/api/v1/payroll/runs/{$decRun->id}/export", ['Accept' => 'application/json'])->assertStatus(403);
        $this->getJson('/api/v1/financial-reports')->assertStatus(403);
        $this->getJson('/api/v1/intelligence/payroll-forecast')->assertStatus(403);

        // Finance can view financial-reports and export payroll CSV, and Python DS bridge stores prediction_runs
        Sanctum::actingAs($fin1);
        $this->getJson('/api/v1/financial-reports')->assertStatus(200)->assertJsonPath('data.tenant_id', 1);
        $this->get("/api/v1/payroll/runs/{$decRun->id}/export")->assertStatus(200);

        Http::fake([
            '*/v1/forecast/payroll' => Http::response([
                'summary' => ['baseline_monthly_idr' => 71790000, 'projected_next_month_idr' => 73000000, 'projected_delta_pct' => 1.69, 'mape_pct' => 2.1],
                'series' => [],
                'cost_drivers' => [],
                'metadata' => ['job_id' => 'ds-test-01', 'model_key' => 'payroll_cost', 'model_version' => '2.8.0', 'dataset_reference' => 'tenant-1'],
            ], 200),
        ]);

        $this->getJson('/api/v1/intelligence/payroll-forecast')
            ->assertStatus(200)
            ->assertJsonPath('data.metadata.job_id', 'ds-test-01');

        $this->assertDatabaseHas('prediction_runs', ['job_id' => 'ds-test-01', 'model_key' => 'payroll_cost']);
    }
}
