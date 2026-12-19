<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Candidate;
use App\Models\Employee;
use App\Models\PayrollRun;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Support\SimpleSpreadsheet;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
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
        $finExec = $this->getJson('/api/v1/analytics/executive')->assertStatus(200);
        $this->assertFalse($finExec->json('data.charts.payroll_trend.restricted'));
        $this->assertTrue($finExec->json('data.insights.restricted'));
        $this->assertSame([], $finExec->json('data.insights.items'));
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

        // Finance can view financial-reports and export payroll CSV, but is blocked from ML forecast (Superadmin only)
        Sanctum::actingAs($fin1);
        $this->getJson('/api/v1/financial-reports')->assertStatus(200)->assertJsonPath('data.tenant_id', 1);
        $this->get("/api/v1/payroll/runs/{$decRun->id}/export")->assertStatus(200);
        $this->getJson('/api/v1/intelligence/payroll-forecast')->assertStatus(403);

        // Superadmin accesses Python DS bridge and stores prediction_runs
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($admin);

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

    public function test_schedules_calendar_and_new_analytics_endpoints_respect_rbac(): void
    {
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        $hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();

        Sanctum::actingAs($hrJkt);
        $this->getJson('/api/v1/schedules?start_date=2026-12-01&end_date=2026-12-31&per_page=10')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['employees', 'shifts', 'approved_leaves'], 'meta' => ['page', 'per_page', 'total', 'start_date', 'end_date']]);

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/analytics/executive')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['kpis' => ['total_retail_sales_idr', 'approved_overtime_hours', 'avg_performance_score']]]);
        $this->getJson('/api/v1/operations/overview')->assertStatus(200);
        $this->getJson('/api/v1/performance')->assertStatus(200);
        $this->getJson('/api/v1/overtime')->assertStatus(200);
        $this->getJson('/api/v1/documents-workflows')->assertStatus(200);
    }

    public function test_schedule_upsert_and_multiday_generate_enforce_hour_only_and_scope(): void
    {
        $hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        $jktEmp = Employee::where('branch_id', 1)->firstOrFail();
        $bandungEmp = Employee::where('full_name', 'Budi Santoso')->firstOrFail();

        Sanctum::actingAs($hrJkt);

        // Minute-level time (08:30) must be rejected (422)
        $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $jktEmp->id,
            'start_date' => '2026-12-21',
            'action' => 'set',
            'shift_code' => 'Custom',
            'start_time' => '08:00',
            'end_time' => '16:30',
        ])->assertStatus(422);

        // Valid hour-only multi-day edit (next week Mon-Wed until 08:00 / 16:00)
        $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $jktEmp->id,
            'start_date' => '2026-12-21',
            'end_date' => '2026-12-23',
            'action' => 'set',
            'shift_code' => 'Custom',
            'start_time' => '08:00',
            'end_time' => '16:00',
            'status' => 'published',
        ])->assertStatus(200)->assertJsonPath('data.affected_days', 3);

        // Set off marks LIBUR explicitly on 2026-12-22
        $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $jktEmp->id,
            'start_date' => '2026-12-22',
            'action' => 'off',
            'status' => 'published',
        ])->assertStatus(200)->assertJsonPath('data.affected_days', 1);
        $this->assertTrue(
            \App\Models\ShiftAssignment::where('employee_id', $jktEmp->id)
                ->whereDate('shift_date', '2026-12-22')
                ->where('shift_code', 'LIBUR')
                ->where('status', 'published')
                ->exists()
        );

        // Set leave creates LeaveRequest, clears shift on that date, and cancel_leave reverts it
        $leaveType = \App\Models\LeaveType::where('tenant_id', 1)->firstOrFail();
        $leaveRes = $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $jktEmp->id,
            'start_date' => '2026-12-23',
            'action' => 'leave',
            'leave_type_id' => $leaveType->id,
            'leave_status' => 'approved',
            'reason' => 'Uji cuti dari kalender shift',
        ])->assertStatus(200)->assertJsonPath('data.action', 'leave');
        $leaveId = $leaveRes->json('data.leave_request_id');
        $this->assertFalse(
            \App\Models\ShiftAssignment::where('employee_id', $jktEmp->id)->whereDate('shift_date', '2026-12-23')->exists()
        );
        $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $jktEmp->id,
            'start_date' => '2026-12-23',
            'action' => 'cancel_leave',
            'leave_request_id' => $leaveId,
        ])->assertStatus(200)->assertJsonPath('data.action', 'cancel_leave');

        // Out-of-scope branch employee is forbidden (403)
        $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $bandungEmp->id,
            'start_date' => '2026-12-21',
            'action' => 'set',
            'shift_code' => 'SHF-DAY',
            'start_time' => '09:00',
            'end_time' => '17:00',
        ])->assertStatus(403);

        // Multi-day branch generate (next week 7 days, unified status published + hour-only + skip_weekends)
        $this->postJson('/api/v1/schedules/generate', [
            'branch_id' => 1,
            'start_date' => '2026-12-21',
            'end_date' => '2026-12-27',
            'shift_code' => 'SHF-DAY',
            'start_time' => '08:00',
            'end_time' => '15:00',
            'status' => 'published',
            'skip_weekends' => true,
        ])->assertStatus(201)->assertJsonPath('data.status', 'published');

        // Saturday 2026-12-26 must be absent when skip_weekends=true, then created when skip_weekends=false
        $this->assertFalse(
            \App\Models\ShiftAssignment::where('employee_id', $jktEmp->id)->whereDate('shift_date', '2026-12-26')->exists()
        );
        $this->postJson('/api/v1/schedules/upsert', [
            'employee_id' => $jktEmp->id,
            'start_date' => '2026-12-26',
            'action' => 'set',
            'shift_code' => 'SHF-DAY',
            'start_time' => '09:00',
            'end_time' => '17:00',
            'skip_weekends' => false,
        ])->assertStatus(200)->assertJsonPath('data.affected_days', 1);
        $this->assertTrue(
            \App\Models\ShiftAssignment::where('employee_id', $jktEmp->id)->whereDate('shift_date', '2026-12-26')->exists()
        );
    }

    public function test_master_data_menus_employees_and_core_crud_enforce_rbac_and_scope(): void
    {
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        $hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        $fin1 = User::where('email', 'finance@nusantara.co.id')->firstOrFail();
        $bandungBranch = \App\Models\Branch::where('code', 'ID-BDG')->firstOrFail();
        $bandungDept = \App\Models\Department::where('branch_id', $bandungBranch->id)->firstOrFail();
        $jktDept = \App\Models\Department::where('branch_id', 1)->firstOrFail();

        // Finance lacks admin.role.manage and hr.employee.create
        Sanctum::actingAs($fin1);
        $this->getJson('/api/v1/master-data/menus')->assertStatus(200);
        $this->postJson('/api/v1/employees', [
            'employee_number' => 'EMP-9999',
            'full_name' => 'Test',
            'email' => 't@nusantara.co.id',
            'branch_id' => 1,
            'department_id' => $jktDept->id,
            'employment_type' => 'permanent',
            'work_pattern' => 'fixed',
            'joined_at' => '2026-12-16',
        ])->assertStatus(403);

        // HR Jakarta can create/update employee in Jakarta (branch 1), blocked in Bandung (403)
        Sanctum::actingAs($hrJkt);
        $this->postJson('/api/v1/master-data/menus', [
            'path' => '/test-menu',
            'label' => 'Test Menu',
            'group_name' => 'Master Data',
            'icon' => 'dataset',
            'sort_order' => 999,
        ])->assertStatus(403);

        $emp = $this->postJson('/api/v1/employees', [
            'employee_number' => 'EMP-MD-1',
            'full_name' => 'Karyawan Master JKT',
            'email' => 'md1@nusantara.co.id',
            'branch_id' => 1,
            'department_id' => $jktDept->id,
            'employment_type' => 'permanent',
            'work_pattern' => 'fixed',
            'joined_at' => '2026-12-16',
        ])->assertStatus(201);
        $empId = $emp->json('data.id');

        $this->postJson('/api/v1/employees', [
            'employee_number' => 'EMP-MD-2',
            'full_name' => 'Karyawan Bandung',
            'email' => 'md2@nusantara.co.id',
            'branch_id' => $bandungBranch->id,
            'department_id' => $bandungDept->id,
            'employment_type' => 'permanent',
            'work_pattern' => 'fixed',
            'joined_at' => '2026-12-16',
        ])->assertStatus(403);

        $this->patchJson("/api/v1/employees/{$empId}", ['full_name' => 'Karyawan Master Updated'])
            ->assertStatus(200)
            ->assertJsonPath('data.full_name', 'Karyawan Master Updated');

        // Superadmin can manage Master Menu (/master-karyawan), ShiftDefinition (hour-only), Branch, LeaveType, Product, Supplier
        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/master-data/overview')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['menus', 'employees_count', 'active_employees_count', 'branches', 'departments', 'positions', 'shifts', 'leave_types', 'products', 'suppliers']]);

        $menuPaths = collect($this->getJson('/api/v1/master-data/menus')->json('data'))->pluck('path')->all();
        $this->assertContains('/master-karyawan', $menuPaths);
        $this->assertNotContains('/master-pasien', $menuPaths);

        $menu = $this->postJson('/api/v1/master-data/menus', [
            'path' => '/master-custom',
            'label' => 'Master Custom',
            'group_name' => 'Master Data',
            'icon' => 'dataset',
            'permission' => 'hr.organization.view',
            'sort_order' => 249,
        ])->assertStatus(201);
        $this->deleteJson('/api/v1/master-data/menus/'.$menu->json('data.id'))->assertStatus(200);

        $this->postJson('/api/v1/master-data/shifts', [
            'code' => 'SHF-TEST',
            'name' => 'Shift Test',
            'start_time' => '08:30',
            'end_time' => '17:00',
        ])->assertStatus(422);

        $this->postJson('/api/v1/master-data/shifts', [
            'code' => 'SHF-TEST',
            'name' => 'Shift Test',
            'start_time' => '08:00',
            'end_time' => '17:00',
        ])->assertStatus(201);

        $this->postJson('/api/v1/master-data/suppliers', [
            'code' => 'SUP-TEST',
            'name' => 'Supplier Test',
            'city' => 'Jakarta',
        ])->assertStatus(201);
        $this->postJson('/api/v1/master-data/products', [
            'code' => 'PRD-TEST',
            'category_code' => 'CAT-01',
            'name' => 'Produk Test',
            'unit_price' => 25000,
            'unit_cost' => 15000,
            'supplier_code' => 'SUP-TEST',
        ])->assertStatus(201);
    }

    public function test_rbac_menu_visibility_and_anti_bypass_across_hr_finance_superadmin(): void
    {
        Http::fake([
            '*' => Http::response([
                'data' => [],
                'tables' => [],
                'models' => [],
                'summary' => [],
                'metrics' => [],
            ], 200),
        ]);

        // 1. Superadmin sees all active menus (29 default; /profil-karyawan is detail-only) + inactive when requested and reaches every endpoint
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($admin);
        $superMenus = $this->getJson('/api/v1/master-data/menus')->assertStatus(200);
        $superPaths = collect($superMenus->json('data'))->pluck('path')->all();
        $this->assertCount(29, $superPaths);
        $this->assertNotContains('/profil-karyawan', $superPaths);
        $this->assertContains('/pengaturan-akses', $superPaths);
        $this->assertContains('/integrasi-api', $superPaths);
        $this->assertContains('/peramalan-gaji', $superPaths);

        // Add an inactive menu to verify include_inactive anti-bypass
        $this->postJson('/api/v1/master-data/menus', [
            'path' => '/menu-nonaktif',
            'label' => 'Menu Nonaktif',
            'group_name' => 'Ringkasan',
            'icon' => 'science',
            'permission' => 'analytics.dashboard.view',
            'sort_order' => 999,
            'is_active' => false,
        ])->assertStatus(201);

        $superAllMenus = $this->getJson('/api/v1/master-data/menus?include_inactive=1')->assertStatus(200);
        $this->assertContains('/menu-nonaktif', collect($superAllMenus->json('data'))->pluck('path')->all());

        $this->getJson('/api/v1/master-data/overview')->assertStatus(200);
        $this->getJson('/api/v1/imports')->assertStatus(200);
        $this->getJson('/api/v1/integrations')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/data-warehouse')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/models')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/anomalies')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/turnover-risk')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/workforce-forecast')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/payroll-forecast')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/productivity-forecast')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/branch-performance')->assertStatus(200);
        $this->getJson('/api/v1/intelligence/segmentation')->assertStatus(200);
        $superExec = $this->getJson('/api/v1/analytics/executive?period=YTD_2026')->assertStatus(200);
        $this->assertSame('YTD_2026', $superExec->json('data.period.key'));
        $this->assertFalse($superExec->json('data.charts.payroll_trend.restricted'));
        $this->assertCount(6, $superExec->json('data.charts.workforce_growth'));
        $this->assertFalse($superExec->json('data.insights.restricted'));
        $this->assertCount(4, $superExec->json('data.insights.items'));

        $mlAndMasterBlocked = [
            '/master-data',
            '/master-karyawan',
            '/wizard-impor',
            '/integrasi-api',
            '/gudang-data',
            '/pemantauan-model',
            '/deteksi-anomali',
            '/prediksi-turnover',
            '/peramalan-sdm',
            '/peramalan-gaji',
            '/peramalan-produktivitas',
            '/prediksi-kinerja-cabang',
            '/segmentasi-tenaga-kerja',
            '/pengaturan-akses',
            '/menu-nonaktif',
        ];

        $mlEndpoints = [
            '/api/v1/integrations',
            '/api/v1/imports',
            '/api/v1/intelligence/data-warehouse',
            '/api/v1/intelligence/models',
            '/api/v1/intelligence/anomalies',
            '/api/v1/intelligence/turnover-risk',
            '/api/v1/intelligence/workforce-forecast',
            '/api/v1/intelligence/payroll-forecast',
            '/api/v1/intelligence/productivity-forecast',
            '/api/v1/intelligence/branch-performance',
            '/api/v1/intelligence/segmentation',
        ];

        // 2. HR scope: operational HR + descriptive BI only; blocked (403) on ALL Master Data & Data ML
        $hr = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($hr);

        $hrMenus = $this->getJson('/api/v1/master-data/menus?include_inactive=1')->assertStatus(200);
        $hrPaths = collect($hrMenus->json('data'))->pluck('path')->all();
        $this->assertContains('/karyawan', $hrPaths);
        $this->assertContains('/penjadwalan-shift', $hrPaths);
        $this->assertContains('/intelijen-cabang', $hrPaths);
        $this->assertNotContains('/proses-penggajian', $hrPaths);
        foreach ($mlAndMasterBlocked as $blockedPath) {
            $this->assertNotContains($blockedPath, $hrPaths);
        }

        foreach ($mlEndpoints as $ep) {
            $this->getJson($ep)->assertStatus(403);
        }
        $this->getJson('/api/v1/master-data/overview')->assertStatus(403);
        $this->postJson('/api/v1/master-data/shifts', ['code' => 'X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/branches', ['code' => 'X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/products', ['code' => 'X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/suppliers', ['code' => 'X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/menus', ['path' => '/hack'])->assertStatus(403);
        $this->postJson('/api/v1/imports/stage', [])->assertStatus(403);

        $hrExec = $this->getJson('/api/v1/analytics/executive')->assertStatus(200);
        $this->assertNull($hrExec->json('data.kpis.latest_payroll_gross'));
        $this->assertSame('restricted', $hrExec->json('data.kpis.latest_payroll_status'));
        $this->assertTrue($hrExec->json('data.charts.payroll_trend.restricted'));
        $this->assertSame([], $hrExec->json('data.charts.payroll_trend.series'));
        $this->assertTrue($hrExec->json('data.insights.restricted'));
        $this->assertSame([], $hrExec->json('data.insights.items'));

        // 3. Finance scope: Finance + descriptive BI + read-only Workforce; blocked (403) on ALL Master Data & Data ML
        $finance = User::where('email', 'finance@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($finance);

        $finMenus = $this->getJson('/api/v1/master-data/menus?include_inactive=1')->assertStatus(200);
        $finPaths = collect($finMenus->json('data'))->pluck('path')->all();
        $this->assertContains('/proses-penggajian', $finPaths);
        $this->assertContains('/karyawan', $finPaths);
        $this->assertContains('/intelijen-cabang', $finPaths);
        $this->assertNotContains('/penjadwalan-shift', $finPaths);
        $this->assertNotContains('/manajemen-cuti', $finPaths);
        foreach ($mlAndMasterBlocked as $blockedPath) {
            $this->assertNotContains($blockedPath, $finPaths);
        }

        foreach ($mlEndpoints as $ep) {
            $this->getJson($ep)->assertStatus(403);
        }
        $this->getJson('/api/v1/master-data/overview')->assertStatus(403);
        $this->postJson('/api/v1/master-data/suppliers', ['code' => 'S-X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/products', ['code' => 'P-X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/shifts', ['code' => 'S-X'])->assertStatus(403);
        $this->postJson('/api/v1/master-data/leave-types', ['code' => 'L-X'])->assertStatus(403);
        $this->postJson('/api/v1/employees', ['full_name' => 'No Perm'])->assertStatus(403);
        $this->getJson('/api/v1/payroll/runs')->assertStatus(200);
        $finExec = $this->getJson('/api/v1/analytics/executive')->assertStatus(200);
        $this->assertFalse($finExec->json('data.charts.payroll_trend.restricted'));
        $this->assertTrue($finExec->json('data.insights.restricted'));
        $this->assertSame([], $finExec->json('data.insights.items'));

        // 4. Expanded AI Analyst semantic layer intents (RBAC + data scoped)
        Sanctum::actingAs($admin);
        $this->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana peringkat skor KPI kinerja cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'kpi_by_branch');
        $this->postJson('/api/v1/ai/ask', ['question' => 'Berapa total penjualan & transaksi per cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'sales_by_branch');
        $this->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana ringkasan status kehadiran per cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'attendance_summary');
        $this->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana ringkasan pengajuan cuti per cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'leave_by_branch');
        $this->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana kondisi stok & inventaris per cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'inventory_summary');
        $this->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana realisasi anggaran cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'budget_summary');
        $this->postJson('/api/v1/ai/ask', ['question' => 'Pertanyaan acak tidak dikenal'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'unrecognized');

        // 5. Cross-tenant consolidation (?all_tenants=1 and X-Tenant-Scope: all) allowed only for platform_superadmin
        $this->getJson('/api/v1/admin/summary?all_tenants=1')->assertStatus(403);
        $this->getJson('/api/v1/intelligence/segmentation?all_tenants=1')->assertStatus(403);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/analytics/executive')->assertStatus(403);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/employees')->assertStatus(403);

        $platform = User::where('email', 'platform@workforce360.id')->firstOrFail();
        Sanctum::actingAs($platform);
        $this->getJson('/api/v1/admin/summary?all_tenants=1')
            ->assertStatus(200)
            ->assertJsonPath('data.tenants_count', 2);
        $this->withHeader('X-Tenant-Scope', 'all')
            ->getJson('/api/v1/analytics/executive')
            ->assertStatus(200)
            ->assertJsonPath('data.kpis.tenants_count', 2);
        $this->withHeader('X-Tenant-Scope', 'all')
            ->getJson('/api/v1/employees')
            ->assertStatus(200);
        $this->getJson('/api/v1/intelligence/segmentation?all_tenants=1&n_clusters=3')
            ->assertStatus(200)
            ->assertJsonPath('data.tenant_scope', 'Seluruh PT (Konsolidasi)');

        // 6. Single-branch AI headcount explanation + GET /employees?status_group=active|inactive
        $this->flushHeaders();
        $hrBandung = User::where('email', 'hr.bandung@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($hrBandung);
        $hc = $this->postJson('/api/v1/ai/ask', ['question' => 'Berapa jumlah karyawan aktif per cabang?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'headcount_by_branch');
        $this->assertCount(1, $hc->json('data.rows'));
        $this->assertArrayHasKey('karyawan_aktif', $hc->json('data.rows.0'));
        $this->assertArrayHasKey('karyawan_tidak_aktif', $hc->json('data.rows.0'));
        $this->assertStringContainsString('1 toko/cabang', (string) $hc->json('data.explanation'));

        $activeList = $this->getJson('/api/v1/employees?status_group=active')->assertStatus(200);
        foreach ($activeList->json('data') as $empRow) {
            $this->assertSame('active', $empRow['status']);
        }
        $inactiveList = $this->getJson('/api/v1/employees?status_group=inactive')->assertStatus(200);
        foreach ($inactiveList->json('data') as $empRow) {
            $this->assertNotSame('active', $empRow['status']);
        }

        // 7. Scoped AI detail tabs (/api/v1/ai/details) + RBAC guard
        $otAsk = $this->postJson('/api/v1/ai/ask', ['question' => 'Cabang mana yang memiliki jam lembur tertinggi?'])
            ->assertStatus(200)
            ->assertJsonPath('data.intent', 'overtime_by_branch');
        $this->assertSame('high_overtime', $otAsk->json('data.detail_tabs.0.key'));

        $this->getJson('/api/v1/ai/details?intent=overtime_by_branch&tab=high_overtime')->assertStatus(200);
        $this->getJson('/api/v1/ai/details?intent=leave_by_branch&tab=approved_leave')->assertStatus(200);
        $this->getJson('/api/v1/ai/details?intent=payroll_cost_summary&tab=with_overtime')->assertStatus(403);
        $this->getJson('/api/v1/ai/details?intent=budget_summary&tab=paid_expenses')->assertStatus(403);
    }

    public function test_platform_all_tenants_scope_across_hr_payroll_and_master_data_and_anti_bypass(): void
    {
        $tenantAdmin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($tenantAdmin);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/schedules')->assertStatus(403);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/payroll/runs')->assertStatus(403);

        $platform = User::where('email', 'platform@workforce360.id')->firstOrFail();
        Sanctum::actingAs($platform);

        $schedules = $this->withHeader('X-Tenant-Scope', 'all')
            ->getJson('/api/v1/schedules?per_page=20')
            ->assertStatus(200);
        $scheduleNames = collect($schedules->json('data.employees'))->pluck('full_name')->all();
        $this->assertContains('Rina Wijaya', $scheduleNames);
        $this->assertContains('Fajar Pratama (Samudra)', $scheduleNames);
        $this->assertSame(6, $schedules->json('meta.total'));

        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/attendance')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/leaves')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/payroll/runs')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/budgets')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/positions')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')
            ->getJson('/api/v1/master-data/overview')
            ->assertStatus(200)
            ->assertJsonPath('data.employees_count', 6);
    }

    public function test_platform_all_tenants_scope_in_ai_ask_and_forecasts(): void
    {
        $tenantAdmin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($tenantAdmin);
        $this->withHeader('X-Tenant-Scope', 'all')
            ->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana peringkat skor KPI kinerja cabang?'])
            ->assertStatus(403);

        $platform = User::where('email', 'platform@workforce360.id')->firstOrFail();
        Sanctum::actingAs($platform);

        $kpi = $this->withHeader('X-Tenant-Scope', 'all')
            ->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana peringkat skor KPI kinerja cabang?'])
            ->assertStatus(200);
        $kpiCabang = collect($kpi->json('data.rows'))->pluck('cabang')->implode('|');
        $this->assertStringContainsString('[NUSANTARA]', $kpiCabang);
        $this->assertStringContainsString('[SAMUDRA]', $kpiCabang);

        $ot = $this->withHeader('X-Tenant-Scope', 'all')
            ->postJson('/api/v1/ai/ask', ['question' => 'Cabang mana yang memiliki jam lembur tertinggi?'])
            ->assertStatus(200);
        $this->assertNotEmpty($ot->json('data.rows'));

        $sales = $this->withHeader('X-Tenant-Scope', 'all')
            ->postJson('/api/v1/ai/ask', ['question' => 'Berapa total penjualan & transaksi per cabang?'])
            ->assertStatus(200);
        $this->assertSame('sales_by_branch', $sales->json('data.intent'));

        $payroll = $this->withHeader('X-Tenant-Scope', 'all')
            ->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana ringkasan biaya payroll terakhir?'])
            ->assertStatus(200);
        $this->assertSame('payroll_cost_summary', $payroll->json('data.intent'));
        $this->assertNotEmpty($payroll->json('data.rows.0.tenant_code'));

        $budget = $this->withHeader('X-Tenant-Scope', 'all')
            ->postJson('/api/v1/ai/ask', ['question' => 'Bagaimana realisasi anggaran cabang?'])
            ->assertStatus(200);
        $this->assertSame('budget_summary', $budget->json('data.intent'));

        Http::fake([
            '127.0.0.1:8002/*' => Http::response([
                'metadata' => ['job_id' => 'ds-all-test', 'model_version' => '1.0.0'],
                'summary' => [],
                'forecast' => [],
                'predictions' => [],
            ], 200),
        ]);

        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/intelligence/workforce-forecast')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/intelligence/payroll-forecast')->assertStatus(200);
        $this->withHeader('X-Tenant-Scope', 'all')->getJson('/api/v1/intelligence/branch-performance')->assertStatus(200);
    }

    public function test_recruitment_candidates_crud_pagination_excel_import_template_and_export(): void
    {
        $finance = User::where('email', 'finance@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($finance);
        $this->getJson('/api/v1/candidates')->assertStatus(403);
        $this->postJson('/api/v1/candidates', [
            'full_name' => 'Test Deny',
            'email' => 'deny@example.com',
            'education' => 'S1',
            'status' => 'Registered',
        ])->assertStatus(403);

        $hr = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($hr);

        $cvUpload = UploadedFile::fake()->createWithContent('cv_budi_santoso.pdf', "%PDF-1.4\nSample CV Content\n%%EOF");
        $created = $this->post('/api/v1/candidates', [
            'full_name' => 'Budi Santoso',
            'email' => 'budi.santoso@example.com',
            'phone' => '081234567890',
            'position_of_interest' => 'Store Supervisor',
            'education' => 'S1 Manajemen',
            'experience' => '4 tahun ritel',
            'cv_file' => $cvUpload,
            'hr_notes' => 'Siap interview teknis',
        ])->assertStatus(201);

        $createdCode = $created->json('data.candidate_code');
        $createdId = $created->json('data.id');
        // Sequential Candidate ID matches tenant code pattern NUSANTARA-CND-01 and defaults status to Register
        $this->assertSame('NUSANTARA-CND-01', $createdCode);
        $this->assertSame('Register', $created->json('data.status'));
        $this->assertTrue((bool) $created->json('data.has_cv_file'));
        // HR role does not see registrar metadata in API responses
        $this->assertNull($created->json('data.registered_by'));
        $this->assertNull($created->json('data.registered_at'));

        // Inline preview & download
        $this->get("/api/v1/candidates/{$createdId}/cv?inline=1")
            ->assertStatus(200)
            ->assertHeader('Content-Disposition', 'inline; filename="cv_budi_santoso.pdf"');

        // Non-PDF CV (.docx), fake HTML-in-PDF, and 0-byte PDF must be rejected (422)
        $docxUpload = UploadedFile::fake()->createWithContent('cv_fake.docx', 'fake docx content');
        $this->post("/api/v1/candidates/{$createdId}/cv", ['cv_file' => $docxUpload])->assertStatus(422);

        $htmlPdfUpload = UploadedFile::fake()->createWithContent('phish.pdf', '<html><script>alert(1)</script></html>');
        $this->post("/api/v1/candidates/{$createdId}/cv", ['cv_file' => $htmlPdfUpload])->assertStatus(422);

        $emptyPdfUpload = UploadedFile::fake()->createWithContent('empty.pdf', '');
        $this->post("/api/v1/candidates/{$createdId}/cv", ['cv_file' => $emptyPdfUpload])->assertStatus(422);

        // Replace CV via multipart POST /candidates/{id}/cv (valid PDF)
        $cvReplace = UploadedFile::fake()->createWithContent('cv_budi_revisi.pdf', "%PDF-1.4\nUpdated CV\n%%EOF");
        $this->post("/api/v1/candidates/{$createdId}/cv", ['cv_file' => $cvReplace])
            ->assertStatus(200)
            ->assertJsonPath('data.cv_filename', 'cv_budi_revisi.pdf');

        // Delete CV via DELETE /candidates/{id}/cv
        $this->deleteJson("/api/v1/candidates/{$createdId}/cv")
            ->assertStatus(200)
            ->assertJsonPath('data.has_cv_file', false)
            ->assertJsonPath('data.cv_filename', null);

        // Chunked CV upload (>3MB path) via JSON chunks
        $chunkPayload = base64_encode("%PDF-1.4\nChunked CV Data\n%%EOF");
        $this->postJson("/api/v1/candidates/{$createdId}/cv", [
            'chunk_data' => $chunkPayload,
            'chunk_index' => 0,
            'total_chunks' => 1,
            'cv_filename' => 'cv_chunked.pdf',
            'cv_mime' => 'application/pdf',
        ])->assertStatus(200)
            ->assertJsonPath('data.has_cv_file', true)
            ->assertJsonPath('data.cv_filename', 'cv_chunked.pdf');

        // Edit candidate profile while candidate_code remains immutable
        $this->patchJson("/api/v1/candidates/{$createdId}", [
            'candidate_code' => 'HACKED-999',
            'full_name' => 'Budi Santoso Updated',
            'email' => 'budi.santoso@example.com',
            'phone' => '081234567891',
            'position_of_interest' => 'Area Manager',
            'education' => 'S1 Manajemen',
            'experience' => '5 tahun ritel',
            'hr_notes' => 'Lolos user interview',
            'status' => 'Register',
        ])->assertStatus(200)
            ->assertJsonPath('data.candidate_code', 'NUSANTARA-CND-01')
            ->assertJsonPath('data.full_name', 'Budi Santoso Updated')
            ->assertJsonPath('data.status', 'Register');

        // Advance candidate through all 6 recruitment pipeline stages: Register -> HR Interview -> Technical Test -> User Interview -> Approval -> Hired
        foreach (['HR Interview', 'Technical Test', 'User Interview', 'Approval', 'Hired'] as $expectedStage) {
            $this->postJson("/api/v1/candidates/{$createdId}/advance", [
                'hr_notes' => "Evaluasi tahap {$expectedStage}",
            ])->assertStatus(200)
                ->assertJsonPath('data.status', $expectedStage);
        }
        // Final decision (Hired/Rejected) cannot be advanced further
        $this->postJson("/api/v1/candidates/{$createdId}/advance", ['status' => 'Rejected'])
            ->assertStatus(422);

        // Download template .xlsx (7 columns only: no Candidate ID, CV, Source, Registered, Status)
        $tplResponse = $this->get('/api/v1/candidates/template')->assertStatus(200);
        $this->assertStringContainsString('spreadsheetml', (string) $tplResponse->headers->get('Content-Type'));
        $this->assertSame([
            'Full Name', 'Email', 'Phone', 'Position of Interest', 'Education', 'Experience', 'HR Notes',
        ], SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS);

        $importRows = [];
        for ($i = 1; $i <= 11; $i++) {
            $importRows[] = [
                "Kandidat Impor {$i}",
                "kandidat{$i}@example.com",
                "081300000{$i}",
                'Kasir Operasional',
                'SMA/SMK',
                '2 tahun kasir',
                'Lolos administrasi',
            ];
        }
        $xlsxBinary = SimpleSpreadsheet::buildXlsxBinary(SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS, $importRows);
        $tmpXlsx = tempnam(sys_get_temp_dir(), 'test_cnd_').'.xlsx';
        file_put_contents($tmpXlsx, $xlsxBinary);
        $xlsxFile = new UploadedFile($tmpXlsx, 'kandidat.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $this->post('/api/v1/candidates/import', ['file' => $xlsxFile])
            ->assertStatus(201)
            ->assertJsonPath('data.imported_count', 11)
            ->assertJsonPath('data.failed_count', 0);
        @unlink($tmpXlsx);

        // Non-Excel CSV import must be rejected (422); only .xlsx is allowed
        $csvContent = implode(';', SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS)."\n"
            ."Siti Aminah;siti.aminah@example.com;0815111222;Admin Gudang;D3;1 tahun logistik;Direkomendasikan\n";
        $csvFile = UploadedFile::fake()->createWithContent('kandidat.csv', $csvContent);
        $this->post('/api/v1/candidates/import', ['file' => $csvFile])->assertStatus(422);

        // Empty Excel (0 data rows), empty cell row, and HTML/phishing/formula payloads must be rejected (422) without inserting anything
        $emptyXlsx = SimpleSpreadsheet::buildXlsxBinary(SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS, []);
        $tmpEmpty = tempnam(sys_get_temp_dir(), 'test_emp_').'.xlsx';
        file_put_contents($tmpEmpty, $emptyXlsx);
        $this->post('/api/v1/candidates/import', ['file' => new UploadedFile($tmpEmpty, 'kosong.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true)])
            ->assertStatus(422);
        @unlink($tmpEmpty);

        $phishXlsx = SimpleSpreadsheet::buildXlsxBinary(SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS, [[
            '<script>alert(1)</script>',
            'phish@example.com',
            '0815111222',
            'Kasir',
            'S1',
            '2 tahun',
            'Klik https://evil-phish.test/login',
        ]]);
        $tmpPhish = tempnam(sys_get_temp_dir(), 'test_phish_').'.xlsx';
        file_put_contents($tmpPhish, $phishXlsx);
        $this->post('/api/v1/candidates/import', ['file' => new UploadedFile($tmpPhish, 'phish.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true)])
            ->assertStatus(422);
        @unlink($tmpPhish);
        $this->assertDatabaseMissing('candidates', ['email' => 'phish@example.com']);

        // Reject manual candidate creation with empty required fields or phishing/HTML/formula payload
        $this->postJson('/api/v1/candidates', [
            'full_name' => 'Attacker',
            'email' => 'atk@example.com',
            'phone' => '08123456789',
            'position_of_interest' => '=HYPERLINK("http://evil.test","Klik")',
            'education' => 'S1',
            'experience' => '1 tahun',
            'hr_notes' => '<b>bold</b>',
        ])->assertStatus(422);
        $this->assertDatabaseMissing('candidates', ['email' => 'atk@example.com']);

        // Verify sequential codes NUSANTARA-CND-02 .. NUSANTARA-CND-12 were generated automatically
        $lastImported = Candidate::where('email', 'kandidat11@example.com')->firstOrFail();
        $this->assertSame('NUSANTARA-CND-12', $lastImported->candidate_code);
        $this->assertSame('Register', $lastImported->status);
        $this->assertSame($hr->name, $lastImported->registered_by);

        // Pagination strictly max 10 rows per page; HR response hides registered_by/at
        $p1 = $this->getJson('/api/v1/candidates?per_page=50&page=1')
            ->assertStatus(200)
            ->assertJsonPath('meta.per_page', 10)
            ->assertJsonPath('meta.can_view_registrar', false)
            ->assertJsonPath('meta.next_candidate_code', 'NUSANTARA-CND-13');
        $this->assertCount(10, $p1->json('data'));
        $this->assertNull($p1->json('data.0.registered_by'));

        // Admin role CAN view registered_by & registered_at
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($admin);
        $adminList = $this->getJson('/api/v1/candidates?per_page=10&page=1')
            ->assertStatus(200)
            ->assertJsonPath('meta.can_view_registrar', true);
        $this->assertSame($hr->name, $adminList->json('data.0.registered_by'));
        $this->assertNotNull($adminList->json('data.0.registered_at'));

        // Plain text-only Excel CSV export contains no Registered By / Registered At / Source columns
        $expRes = $this->get('/api/v1/candidates/export')->assertStatus(200);
        $csvBody = $expRes->streamedContent();
        $firstLine = strtok($csvBody, "\r\n");
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csvBody);
        $this->assertStringNotContainsString('Registered By', (string) $firstLine);
        $this->assertStringNotContainsString('Registered At', (string) $firstLine);
        $this->assertStringNotContainsString('Source', (string) $firstLine);
        $this->assertStringContainsString('Budi Santoso Updated', $csvBody);
        $this->assertStringContainsString('Kandidat Impor 11', $csvBody);
    }

    public function test_import_wizard_excel_template_stage_and_commit(): void
    {
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($admin);

        $tpl = $this->get('/api/v1/imports/template')->assertStatus(200);
        $this->assertStringContainsString('spreadsheetml', (string) $tpl->headers->get('Content-Type'));

        $branch = \App\Models\Branch::where('tenant_id', 1)->firstOrFail();
        $dept = \App\Models\Department::where('tenant_id', 1)->firstOrFail();

        $xlsxBinary = SimpleSpreadsheet::buildXlsxBinary(
            ['Employee Number', 'Full Name', 'Email', 'Branch Code', 'Department Code'],
            [['EMP-XLSX-901', 'Bintang Pratama', 'bintang.pratama@nusantara.co.id', $branch->code, $dept->code]]
        );
        $tmp = tempnam(sys_get_temp_dir(), 'test_wiz_').'.xlsx';
        file_put_contents($tmp, $xlsxBinary);
        $file = new UploadedFile($tmp, 'karyawan.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $staged = $this->post('/api/v1/imports/stage', ['file' => $file])
            ->assertStatus(201)
            ->assertJsonPath('data.valid_rows', 1)
            ->assertJsonPath('data.error_rows', 0);
        @unlink($tmp);

        $batchId = $staged->json('data.id');
        $this->postJson("/api/v1/imports/{$batchId}/commit")
            ->assertStatus(200)
            ->assertJsonPath('meta.inserted_rows', 1);

        $this->assertDatabaseHas('employees', ['employee_number' => 'EMP-XLSX-901']);
    }

    public function test_opsi_a_requisition_quota_and_auto_employee_on_approval(): void
    {
        $admin = User::where('email', 'superadmin@nusantara.co.id')->firstOrFail();
        Sanctum::actingAs($admin);

        $branch = \App\Models\Branch::where('tenant_id', 1)->firstOrFail();
        $dept = \App\Models\Department::where('tenant_id', 1)->firstOrFail();
        $position = \App\Models\Position::where('tenant_id', 1)->firstOrFail();

        $reqRes = $this->postJson('/api/v1/requisitions', [
            'branch_id' => $branch->id,
            'department_id' => $dept->id,
            'position_id' => $position->id,
            'position_title' => $position->title,
            'headcount_needed' => 1,
            'reason' => 'Ekspansi shift Q4',
        ])->assertStatus(201)
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.stage', 'open');

        $reqId = (int) $reqRes->json('data.id');

        $candRes = $this->postJson('/api/v1/candidates', [
            'requisition_id' => $reqId,
            'full_name' => 'Raka Wijaya',
            'email' => 'raka.wijaya@example.test',
            'phone' => '081299988877',
            'education' => 'S1 Teknik',
            'experience' => '3 tahun operasional',
            'hr_notes' => 'Lolos screening awal',
        ])->assertStatus(201)
            ->assertJsonPath('data.requisition_id', $reqId)
            ->assertJsonPath('data.position_of_interest', $position->title);

        $candId = (int) $candRes->json('data.id');

        $this->getJson('/api/v1/requisitions')
            ->assertStatus(200)
            ->assertJsonFragment([
                'id' => $reqId,
                'applicants_count' => 1,
                'hired_count' => 0,
                'remaining_needed' => 1,
                'stage' => 'in_progress',
            ]);

        foreach (['HR Interview', 'Technical Test', 'User Interview', 'Approval'] as $nextStage) {
            $this->postJson("/api/v1/candidates/{$candId}/advance", ['status' => $nextStage])
                ->assertStatus(200)
                ->assertJsonPath('data.status', $nextStage);
        }

        $hiredRes = $this->postJson("/api/v1/candidates/{$candId}/advance", ['status' => 'Hired'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'Hired');

        $empId = (int) $hiredRes->json('data.hired_employee_id');
        $this->assertGreaterThan(0, $empId);
        $this->assertDatabaseHas('employees', [
            'id' => $empId,
            'tenant_id' => 1,
            'branch_id' => $branch->id,
            'department_id' => $dept->id,
            'position_id' => $position->id,
            'email' => 'raka.wijaya@example.test',
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('employee_assignments', [
            'employee_id' => $empId,
            'branch_id' => $branch->id,
            'department_id' => $dept->id,
            'position_id' => $position->id,
        ]);

        // Idempotency: calling Hired update again must not create a duplicate employee
        $this->patchJson("/api/v1/candidates/{$candId}", [
            'full_name' => 'Raka Wijaya',
            'email' => 'raka.wijaya@example.test',
            'phone' => '081299988877',
            'position_of_interest' => $position->title,
            'education' => 'S1 Teknik',
            'experience' => '3 tahun operasional',
            'hr_notes' => 'Disetujui',
            'status' => 'Hired',
        ])->assertStatus(200)
            ->assertJsonPath('data.hired_employee_id', $empId);
        $this->assertSame(1, \App\Models\Employee::where('email', 'raka.wijaya@example.test')->count());

        $this->assertDatabaseHas('requisitions', [
            'id' => $reqId,
            'status' => 'closed',
            'stage' => 'fulfilled',
            'candidates_count' => 1,
        ]);

        // Latest hired employee appears first in Direktori Karyawan & Penjadwalan Shift, with case-insensitive search
        $this->getJson('/api/v1/employees?per_page=5')
            ->assertStatus(200)
            ->assertJsonPath('data.0.id', $empId);
        $this->getJson('/api/v1/employees?search=raka')
            ->assertStatus(200)
            ->assertJsonPath('data.0.id', $empId);

        $this->getJson('/api/v1/schedules?per_page=5')
            ->assertStatus(200)
            ->assertJsonPath('data.employees.0.id', $empId);
        $this->getJson('/api/v1/schedules?search=raka')
            ->assertStatus(200)
            ->assertJsonPath('data.employees.0.id', $empId);
    }

    public function test_hr_branch_isolation_for_candidates_and_auto_employee(): void
    {
        $hrBandung = User::where('email', 'hr.bandung@nusantara.co.id')->firstOrFail();
        $hrJakarta = User::where('email', 'hr.jakarta@nusantara.co.id')->firstOrFail();
        $bandungBranch = \App\Models\Branch::where('tenant_id', 1)->where('code', 'ID-BDG')->firstOrFail();
        $bandungDept = \App\Models\Department::where('tenant_id', 1)->where('branch_id', $bandungBranch->id)->firstOrFail();

        Sanctum::actingAs($hrBandung);
        $created = $this->postJson('/api/v1/candidates', [
            'full_name' => 'Nadia Putri',
            'email' => 'nadia.putri@bandung.test',
            'phone' => '081344556677',
            'position_of_interest' => 'Kasir Cabang Bandung',
            'education' => 'S1',
            'experience' => '2 tahun ritel',
            'hr_notes' => 'Kandidat Bandung terverifikasi',
        ])->assertStatus(201)
            ->assertJsonPath('data.branch_id', $bandungBranch->id);

        $candId = (int) $created->json('data.id');

        // HR Jakarta/Cikarang cannot view or mutate candidates registered in Cabang Bandung
        Sanctum::actingAs($hrJakarta);
        $this->getJson('/api/v1/candidates?search=nadia')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');
        $this->postJson("/api/v1/candidates/{$candId}/advance", ['status' => 'HR Interview'])
            ->assertStatus(404);

        // HR Bandung advances Nadia Putri to Hired -> auto employee lands in Cabang Bandung & appears immediately
        Sanctum::actingAs($hrBandung);
        foreach (['HR Interview', 'Technical Test', 'User Interview', 'Approval'] as $stage) {
            $this->postJson("/api/v1/candidates/{$candId}/advance", ['status' => $stage])->assertStatus(200);
        }
        $hired = $this->postJson("/api/v1/candidates/{$candId}/advance", ['status' => 'Hired'])
            ->assertStatus(200);
        $empId = (int) $hired->json('data.hired_employee_id');

        $this->assertDatabaseHas('employees', [
            'id' => $empId,
            'branch_id' => $bandungBranch->id,
            'department_id' => $bandungDept->id,
        ]);

        $this->getJson('/api/v1/employees?search=nadia')
            ->assertStatus(200)
            ->assertJsonPath('data.0.id', $empId);
        $this->getJson('/api/v1/schedules?search=nadia')
            ->assertStatus(200)
            ->assertJsonPath('data.employees.0.id', $empId);

        // HR Jakarta still cannot see Nadia in Direktori Karyawan
        Sanctum::actingAs($hrJakarta);
        $this->getJson('/api/v1/employees?search=nadia')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');
    }
}
