<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Department;
use App\Models\Position;
use App\Models\Requisition;
use App\Models\TrainingCourse;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OrganizationController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private AuditLogger $audit,
    ) {}

    public function units(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $allTenants = $this->tenantContext->isAllTenantsScope();

        if ($allTenants) {
            $tenantCodes = \App\Models\Tenant::where('status', 'active')->pluck('code', 'id');
            $branches = Branch::whereIn('tenant_id', $tenantCodes->keys())
                ->withCount('employees')
                ->orderBy('tenant_id')
                ->orderBy('id')
                ->get()
                ->map(function (Branch $b) use ($tenantCodes) {
                    $b->name = '['.($tenantCodes[$b->tenant_id] ?? "PT{$b->tenant_id}").'] '.$b->name;
                    return $b;
                });
            $departments = Department::whereIn('tenant_id', $tenantCodes->keys())
                ->with('branch:id,name,code')
                ->orderBy('tenant_id')
                ->orderBy('id')
                ->get();

            return ApiResponse::success([
                'branches' => $branches,
                'departments' => $departments,
            ]);
        }

        $scopes = $this->scope->scopesFor($user, $tenantId);

        $branchQuery = Branch::where('tenant_id', $tenantId)->withCount('employees');
        $deptQuery = Department::where('tenant_id', $tenantId)->with('branch:id,name,code');

        if (!$scopes->contains('scope_type', 'tenant')) {
            $branchIds = $scopes->where('scope_type', 'branch')->pluck('scope_id')->filter()->values();
            $deptIds = $scopes->where('scope_type', 'department')->pluck('scope_id')->filter()->values();
            if ($branchIds->isEmpty() && $deptIds->isEmpty()) {
                return ApiResponse::success(['branches' => [], 'departments' => []]);
            }
            if ($branchIds->isNotEmpty()) {
                $branchQuery->whereIn('id', $branchIds);
                $deptQuery->whereIn('branch_id', $branchIds);
            }
            if ($deptIds->isNotEmpty()) {
                $deptQuery->whereIn('id', $deptIds);
            }
        }

        return ApiResponse::success([
            'branches' => $branchQuery->orderBy('id')->get(),
            'departments' => $deptQuery->orderBy('id')->get(),
        ]);
    }

    public function positions(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $positions = Position::where('tenant_id', $tenantId)->with('department:id,name,branch_id')->orderBy('id')->get();

        return ApiResponse::success($positions);
    }

    public function storePosition(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('positions', 'code')->where('tenant_id', $tenantId)],
            'title' => ['required', 'string', 'max:120'],
            'job_family' => ['required', 'string', 'max:80'],
            'job_level' => ['required', 'string', 'max:40'],
            'department_id' => ['nullable', 'integer', Rule::exists('departments', 'id')->where('tenant_id', $tenantId)],
            'headcount_target' => ['required', 'integer', 'min:1'],
            'base_salary_min' => ['required', 'numeric', 'min:0'],
            'base_salary_max' => ['required', 'numeric', 'gte:base_salary_min'],
        ]);

        $pos = Position::create(array_merge($data, ['tenant_id' => $tenantId, 'status' => 'active']));
        $this->audit->log($tenantId, $request->user()->id, 'position.created', 'position', $pos->id, null, $pos->toArray());

        return ApiResponse::success($pos, [], 201);
    }

    public function requisitions(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $query = Requisition::where('tenant_id', $tenantId)->with(['branch:id,name', 'department:id,name']);
        $this->scope->applyScope($query, $request->user(), $tenantId, '', 'branch_id', 'department_id', null);

        return ApiResponse::success($query->orderBy('id')->get());
    }

    public function trainings()
    {
        $tenantId = $this->tenantContext->id();

        return ApiResponse::success(TrainingCourse::where('tenant_id', $tenantId)->orderBy('id')->get());
    }
}
