<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveType;
use App\Models\MasterMenu;
use App\Models\Position;
use App\Models\ShiftDefinition;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\MasterDataBootstrapService;
use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class MasterDataController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private AuditLogger $audit,
        private MasterDataBootstrapService $bootstrap,
        private RbacService $rbac,
    ) {}

    public function menus(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $this->bootstrap->ensureDefaultsForTenant($tenantId);

        $includeInactive = $request->boolean('include_inactive')
            && $this->rbac->hasPermission($user, $tenantId, 'admin.role.view');

        $q = MasterMenu::where('tenant_id', $tenantId);
        if (!$includeInactive) {
            $q->where('is_active', true);
        }

        $userPerms = array_flip($this->rbac->permissionsFor($user, $tenantId));
        $menus = $q->orderBy('sort_order')->orderBy('id')->get()
            ->filter(fn (MasterMenu $m) => !$m->permission || isset($userPerms[$m->permission]))
            ->values();

        return ApiResponse::success($menus);
    }

    public function storeMenu(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $this->bootstrap->ensureDefaultsForTenant($tenantId);
        $data = $request->validate([
            'path' => ['required', 'string', 'max:120', Rule::unique('master_menus', 'path')->where('tenant_id', $tenantId)],
            'label' => ['required', 'string', 'max:120'],
            'group_name' => ['required', 'string', 'max:80'],
            'icon' => ['required', 'string', 'max:60'],
            'permission' => ['nullable', 'string', 'max:80'],
            'sort_order' => ['required', 'integer', 'min:0', 'max:9999'],
            'is_active' => ['boolean'],
        ]);

        $menu = MasterMenu::create(array_merge($data, [
            'tenant_id' => $tenantId,
            'is_active' => $data['is_active'] ?? true,
        ]));
        $this->audit->log($tenantId, $request->user()->id, 'master_menu.created', 'master_menu', $menu->id, null, $menu->toArray());

        return ApiResponse::success($menu, [], 201);
    }

    public function updateMenu(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $menu = MasterMenu::where('tenant_id', $tenantId)->findOrFail($id);
        $data = $request->validate([
            'path' => ['sometimes', 'string', 'max:120', Rule::unique('master_menus', 'path')->where('tenant_id', $tenantId)->ignore($menu->id)],
            'label' => ['sometimes', 'string', 'max:120'],
            'group_name' => ['sometimes', 'string', 'max:80'],
            'icon' => ['sometimes', 'string', 'max:60'],
            'permission' => ['nullable', 'string', 'max:80'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $before = $menu->toArray();
        $menu->update($data);
        $this->audit->log($tenantId, $request->user()->id, 'master_menu.updated', 'master_menu', $menu->id, $before, $menu->toArray());

        return ApiResponse::success($menu);
    }

    public function destroyMenu(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $menu = MasterMenu::where('tenant_id', $tenantId)->findOrFail($id);
        $before = $menu->toArray();
        $menu->delete();
        $this->audit->log($tenantId, $request->user()->id, 'master_menu.deleted', 'master_menu', $id, $before);

        return ApiResponse::success(['deleted' => true]);
    }

    public function overview(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $allTenants = $this->tenantContext->isAllTenantsScope();
        $this->bootstrap->ensureDefaultsForTenant($tenantId);

        $targetTenantIds = $allTenants ? $this->scope->activeTenantIds() : [$tenantId];
        $branchIds = $allTenants ? null : $this->scopedBranchIds($user, $tenantId);

        $branchesQ = Branch::whereIn('tenant_id', $targetTenantIds)->withCount('employees');
        $deptsQ = Department::whereIn('tenant_id', $targetTenantIds)->with('branch:id,name');
        $empQ = Employee::query();
        $this->scope->applyReadContextScope($empQ, $user, $this->tenantContext);
        if ($branchIds !== null) {
            $ids = $branchIds ?: [-1];
            $branchesQ->whereIn('id', $ids);
            $deptsQ->whereIn('branch_id', $ids);
        }

        $canViewMenus = $this->rbac->hasPermission($user, $tenantId, 'admin.role.view');
        $canViewShifts = $this->rbac->hasPermission($user, $tenantId, 'hr.schedule.view');
        $canViewLeaveTypes = $this->rbac->hasPermission($user, $tenantId, 'hr.leave.view');
        $canViewRetail = $this->rbac->hasPermission($user, $tenantId, 'finance.budget.view')
            || $this->rbac->hasPermission($user, $tenantId, 'admin.system.manage');

        return ApiResponse::success([
            'menus' => $canViewMenus ? MasterMenu::where('tenant_id', $tenantId)->orderBy('sort_order')->orderBy('id')->get() : [],
            'employees_count' => $empQ->count(),
            'active_employees_count' => (clone $empQ)->where('status', 'active')->count(),
            'branches' => $branchesQ->orderBy('tenant_id')->orderBy('id')->get(),
            'departments' => $deptsQ->orderBy('tenant_id')->orderBy('id')->get(),
            'positions' => Position::whereIn('tenant_id', $targetTenantIds)->with('department:id,name')->orderBy('tenant_id')->orderBy('id')->get(),
            'shifts' => $canViewShifts ? ShiftDefinition::whereIn('tenant_id', $targetTenantIds)->orderBy('tenant_id')->orderBy('id')->get() : [],
            'leave_types' => $canViewLeaveTypes ? LeaveType::whereIn('tenant_id', $targetTenantIds)->orderBy('tenant_id')->orderBy('id')->get() : [],
            'products' => $canViewRetail ? DB::table('products')->whereIn('tenant_id', $targetTenantIds)->orderBy('tenant_id')->orderBy('id')->get() : [],
            'suppliers' => $canViewRetail ? DB::table('suppliers')->whereIn('tenant_id', $targetTenantIds)->orderBy('tenant_id')->orderBy('id')->get() : [],
        ]);
    }

    public function storeBranch(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('branches', 'code')->where('tenant_id', $tenantId)],
            'name' => ['required', 'string', 'max:120'],
            'city' => ['required', 'string', 'max:80'],
            'region' => ['required', 'string', 'max:80'],
            'kpi_score' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);

        $branch = Branch::create(array_merge($data, [
            'tenant_id' => $tenantId,
            'kpi_score' => $data['kpi_score'] ?? 85,
            'status' => $data['status'] ?? 'active',
        ]));
        $this->audit->log($tenantId, $request->user()->id, 'branch.created', 'branch', $branch->id, null, $branch->toArray());

        return ApiResponse::success($branch, [], 201);
    }

    public function updateBranch(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $branch = Branch::where('tenant_id', $tenantId)->findOrFail($id);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'city' => ['sometimes', 'string', 'max:80'],
            'region' => ['sometimes', 'string', 'max:80'],
            'kpi_score' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
        ]);
        $branch->update($data);
        return ApiResponse::success($branch);
    }

    public function storeDepartment(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'code' => ['required', 'string', 'max:32', Rule::unique('departments', 'code')->where('tenant_id', $tenantId)],
            'name' => ['required', 'string', 'max:120'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);
        $dept = Department::create(array_merge($data, ['tenant_id' => $tenantId, 'status' => $data['status'] ?? 'active']));
        return ApiResponse::success($dept->load('branch:id,name'), [], 201);
    }

    public function updateDepartment(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $dept = Department::where('tenant_id', $tenantId)->findOrFail($id);
        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'name' => ['sometimes', 'string', 'max:120'],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
        ]);
        $dept->update($data);
        return ApiResponse::success($dept->load('branch:id,name'));
    }

    public function updatePosition(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $pos = Position::where('tenant_id', $tenantId)->findOrFail($id);
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:120'],
            'job_family' => ['sometimes', 'string', 'max:80'],
            'job_level' => ['sometimes', 'string', 'max:40'],
            'department_id' => ['nullable', 'integer', Rule::exists('departments', 'id')->where('tenant_id', $tenantId)],
            'headcount_target' => ['sometimes', 'integer', 'min:1'],
            'base_salary_min' => ['sometimes', 'numeric', 'min:0'],
            'base_salary_max' => ['sometimes', 'numeric', 'min:0'],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
        ]);
        $pos->update($data);
        return ApiResponse::success($pos->load('department:id,name'));
    }

    public function storeShift(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('shift_definitions', 'code')->where('tenant_id', $tenantId)],
            'name' => ['required', 'string', 'max:80'],
            'start_time' => ['required', 'regex:/^([01]\d|2[0-3]):00$/'],
            'end_time' => ['required', 'regex:/^([01]\d|2[0-3]):00$/'],
            'is_active' => ['boolean'],
        ]);
        $shift = ShiftDefinition::create(array_merge($data, ['tenant_id' => $tenantId, 'is_active' => $data['is_active'] ?? true]));
        return ApiResponse::success($shift, [], 201);
    }

    public function updateShift(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $shift = ShiftDefinition::where('tenant_id', $tenantId)->findOrFail($id);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'start_time' => ['sometimes', 'regex:/^([01]\d|2[0-3]):00$/'],
            'end_time' => ['sometimes', 'regex:/^([01]\d|2[0-3]):00$/'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
        $shift->update($data);
        return ApiResponse::success($shift);
    }

    public function storeLeaveType(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('leave_types', 'code')->where('tenant_id', $tenantId)],
            'name' => ['required', 'string', 'max:120'],
            'annual_quota' => ['required', 'integer', 'min:0', 'max:365'],
            'allow_negative' => ['boolean'],
        ]);
        $lt = LeaveType::create(array_merge($data, ['tenant_id' => $tenantId, 'allow_negative' => $data['allow_negative'] ?? false]));
        return ApiResponse::success($lt, [], 201);
    }

    public function updateLeaveType(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $lt = LeaveType::where('tenant_id', $tenantId)->findOrFail($id);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'annual_quota' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'allow_negative' => ['sometimes', 'boolean'],
        ]);
        $lt->update($data);
        return ApiResponse::success($lt);
    }

    public function storeProduct(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('products', 'code')->where('tenant_id', $tenantId)],
            'category_code' => ['required', 'string', 'max:40'],
            'name' => ['required', 'string', 'max:150'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'unit_cost' => ['required', 'numeric', 'min:0'],
            'supplier_code' => ['required', 'string', 'max:40'],
        ]);
        $now = now();
        $id = DB::table('products')->insertGetId(array_merge($data, ['tenant_id' => $tenantId, 'created_at' => $now, 'updated_at' => $now]));
        return ApiResponse::success(DB::table('products')->find($id), [], 201);
    }

    public function updateProduct(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $row = DB::table('products')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (!$row) {
            return ApiResponse::error('NOT_FOUND', 'Produk tidak ditemukan.', 404);
        }
        $data = $request->validate([
            'category_code' => ['sometimes', 'string', 'max:40'],
            'name' => ['sometimes', 'string', 'max:150'],
            'unit_price' => ['sometimes', 'numeric', 'min:0'],
            'unit_cost' => ['sometimes', 'numeric', 'min:0'],
            'supplier_code' => ['sometimes', 'string', 'max:40'],
        ]);
        DB::table('products')->where('id', $id)->update(array_merge($data, ['updated_at' => now()]));
        return ApiResponse::success(DB::table('products')->find($id));
    }

    public function storeSupplier(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('suppliers', 'code')->where('tenant_id', $tenantId)],
            'name' => ['required', 'string', 'max:150'],
            'city' => ['required', 'string', 'max:80'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);
        $now = now();
        $id = DB::table('suppliers')->insertGetId(array_merge($data, [
            'tenant_id' => $tenantId,
            'status' => $data['status'] ?? 'active',
            'created_at' => $now,
            'updated_at' => $now,
        ]));
        return ApiResponse::success(DB::table('suppliers')->find($id), [], 201);
    }

    public function updateSupplier(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $row = DB::table('suppliers')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (!$row) {
            return ApiResponse::error('NOT_FOUND', 'Supplier tidak ditemukan.', 404);
        }
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'city' => ['sometimes', 'string', 'max:80'],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
        ]);
        DB::table('suppliers')->where('id', $id)->update(array_merge($data, ['updated_at' => now()]));
        return ApiResponse::success(DB::table('suppliers')->find($id));
    }

    private function scopedBranchIds($user, int $tenantId): ?array
    {
        $scopes = $this->scope->scopesFor($user, $tenantId);
        if ($scopes->contains('scope_type', 'tenant')) {
            return null;
        }

        return $scopes->where('scope_type', 'branch')
            ->pluck('scope_id')
            ->filter()
            ->map('intval')
            ->values()
            ->all();
    }
}
