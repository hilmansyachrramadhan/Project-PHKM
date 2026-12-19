<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAssignment;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class EmployeeController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private RbacService $rbac,
        private AuditLogger $audit,
    ) {}

    public function index(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $allTenants = $this->tenantContext->isAllTenantsScope();

        $query = Employee::query()->with(['branch:id,name,code', 'department:id,name', 'position:id,title,job_level']);
        if (!$allTenants) {
            $this->scope->applyScope($query, $user, $tenantId);
        }

        if ($request->filled('branch_id')) {
            $query->where('branch_id', (int) $request->input('branch_id'));
        }
        if ($request->filled('department_id')) {
            $query->where('department_id', (int) $request->input('department_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->input('status_group') === 'active') {
            $query->where('status', 'active');
        } elseif ($request->input('status_group') === 'inactive') {
            $query->where('status', '!=', 'active');
        }
        if ($request->filled('work_pattern')) {
            $query->where('work_pattern', $request->input('work_pattern'));
        }
        if ($search = trim((string) $request->input('search', ''))) {
            $term = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(full_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(employee_number) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$term]);
            });
        }

        $perPage = min((int) $request->input('per_page', 20), 100);
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        $canSeeSalary = $this->canViewCompensation($user, $tenantId);
        $items = collect($paginator->items())->map(fn (Employee $emp) => $this->serializeEmployee($emp, $canSeeSalary));

        return ApiResponse::success($items, [
            'page' => $paginator->currentPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
        ]);
    }

    public function store(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'employee_number' => [
                'required', 'string', 'max:50',
                Rule::unique('employees', 'employee_number')->where('tenant_id', $tenantId),
            ],
            'full_name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'department_id' => ['required', 'integer', Rule::exists('departments', 'id')->where('tenant_id', $tenantId)],
            'position_id' => ['nullable', 'integer', Rule::exists('positions', 'id')->where('tenant_id', $tenantId)],
            'employment_type' => ['required', Rule::in(['permanent', 'contract', 'shift'])],
            'work_pattern' => ['required', Rule::in(['fixed', 'shift'])],
            'status' => ['sometimes', Rule::in(['candidate', 'onboarding', 'active', 'probation'])],
            'joined_at' => ['required', 'date'],
            'base_salary' => ['nullable', 'numeric', 'min:0'],
        ]);

        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, (int) $data['branch_id'], (int) $data['department_id'])) {
            return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki scope akses untuk cabang atau departemen tersebut.', 403);
        }

        $employee = DB::transaction(function () use ($data, $tenantId, $user) {
            $emp = Employee::create([
                'tenant_id' => $tenantId,
                'branch_id' => $data['branch_id'],
                'department_id' => $data['department_id'],
                'position_id' => $data['position_id'] ?? null,
                'employee_number' => $data['employee_number'],
                'full_name' => $data['full_name'],
                'email' => $data['email'],
                'phone' => $data['phone'] ?? null,
                'employment_type' => $data['employment_type'],
                'work_pattern' => $data['work_pattern'],
                'status' => $data['status'] ?? 'active',
                'joined_at' => $data['joined_at'],
                'base_salary' => $data['base_salary'] ?? 0,
            ]);

            EmployeeAssignment::create([
                'tenant_id' => $tenantId,
                'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id,
                'department_id' => $emp->department_id,
                'position_id' => $emp->position_id,
                'effective_date' => $emp->joined_at,
                'reason' => 'Penempatan awal',
                'changed_by_user_id' => $user->id,
            ]);

            $this->audit->log($tenantId, $user->id, 'employee.created', 'employee', $emp->id, null, $emp->toArray());

            return $emp;
        });

        $employee->load(['branch:id,name,code', 'department:id,name', 'position:id,title,job_level']);

        return ApiResponse::success(
            $this->serializeEmployee($employee, $this->canViewCompensation($user, $tenantId)),
            [],
            201
        );
    }

    public function show(Request $request, int $id)
    {
        $employee = Employee::with(['branch:id,name,code', 'department:id,name', 'position:id,title,job_level', 'assignments'])
            ->find($id);

        if (!$employee || Gate::denies('view', $employee)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Data karyawan tidak ditemukan.', 404);
        }

        return ApiResponse::success(
            $this->serializeEmployee($employee, $this->canViewCompensation($request->user(), $this->tenantContext->id()), true)
        );
    }

    public function update(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $employee = Employee::find($id);

        if (!$employee || Gate::denies('update', $employee)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Data karyawan tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'full_name' => ['sometimes', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'branch_id' => ['sometimes', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'department_id' => ['sometimes', 'integer', Rule::exists('departments', 'id')->where('tenant_id', $tenantId)],
            'position_id' => ['nullable', 'integer', Rule::exists('positions', 'id')->where('tenant_id', $tenantId)],
            'status' => ['sometimes', Rule::in(['active', 'probation', 'leave', 'suspended', 'resigned', 'terminated', 'archived'])],
            'work_pattern' => ['sometimes', Rule::in(['fixed', 'shift'])],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $targetBranch = (int) ($data['branch_id'] ?? $employee->branch_id);
        $targetDept = (int) ($data['department_id'] ?? $employee->department_id);
        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, $targetBranch, $targetDept)) {
            return ApiResponse::error('FORBIDDEN', 'Target cabang/departemen berada di luar scope akses Anda.', 403);
        }

        $before = $employee->toArray();

        DB::transaction(function () use ($employee, $data, $tenantId, $user, $before) {
            $placementChanged = (isset($data['branch_id']) && (int) $data['branch_id'] !== $employee->branch_id)
                || (isset($data['department_id']) && (int) $data['department_id'] !== $employee->department_id)
                || (array_key_exists('position_id', $data) && $data['position_id'] !== $employee->position_id);

            $employee->fill(collect($data)->except('reason')->all())->save();

            if ($placementChanged) {
                EmployeeAssignment::create([
                    'tenant_id' => $tenantId,
                    'employee_id' => $employee->id,
                    'branch_id' => $employee->branch_id,
                    'department_id' => $employee->department_id,
                    'position_id' => $employee->position_id,
                    'effective_date' => now()->toDateString(),
                    'reason' => $data['reason'] ?? 'Mutasi / penyesuaian posisi',
                    'changed_by_user_id' => $user->id,
                ]);
            }

            $this->audit->log($tenantId, $user->id, 'employee.updated', 'employee', $employee->id, $before, $employee->toArray(), $data['reason'] ?? null);
        });

        $employee->load(['branch:id,name,code', 'department:id,name', 'position:id,title,job_level']);

        return ApiResponse::success($this->serializeEmployee($employee, $this->canViewCompensation($user, $tenantId)));
    }

    public function destroy(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $employee = Employee::find($id);

        if (!$employee || Gate::denies('delete', $employee)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Data karyawan tidak ditemukan.', 404);
        }

        $before = $employee->toArray();
        $employee->update(['status' => 'archived']);
        $this->audit->log($tenantId, $user->id, 'employee.archived', 'employee', $employee->id, $before, $employee->toArray(), $request->input('reason', 'Arsip data karyawan'));

        return ApiResponse::success(['id' => $employee->id, 'status' => 'archived']);
    }

    private function canViewCompensation($user, int $tenantId): bool
    {
        return $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view')
            || $this->rbac->hasPermission($user, $tenantId, 'hr.compensation.view');
    }

    private function serializeEmployee(Employee $employee, bool $includeSalary, bool $includeAssignments = false): array
    {
        $payload = [
            'id' => $employee->id,
            'employee_number' => $employee->employee_number,
            'full_name' => $employee->full_name,
            'email' => $employee->email,
            'phone' => $employee->phone,
            'branch' => $employee->branch,
            'department' => $employee->department,
            'position' => $employee->position,
            'employment_type' => $employee->employment_type,
            'work_pattern' => $employee->work_pattern,
            'status' => $employee->status,
            'joined_at' => $employee->joined_at?->toDateString(),
        ];

        if ($includeSalary) {
            $payload['base_salary'] = $employee->base_salary;
            $payload['npwp'] = $employee->npwp;
        }

        if ($includeAssignments) {
            $payload['assignments'] = $employee->assignments;
        }

        return $payload;
    }
}
