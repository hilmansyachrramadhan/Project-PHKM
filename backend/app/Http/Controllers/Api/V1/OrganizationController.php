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
        $positions = $this->scope->applyTenantOrAllFilter(Position::query(), $this->tenantContext)
            ->with('department:id,name,branch_id')
            ->orderBy('id')
            ->get();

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
        $query = Requisition::query()
            ->with(['tenant:id,code,name', 'branch:id,name', 'department:id,name', 'position:id,title,code,base_salary_min'])
            ->withCount([
                'candidates as applicants_count',
                'candidates as hired_count' => fn ($q) => $q->where('status', 'Hired'),
            ]);
        $this->scope->applyReadContextScope($query, $request->user(), $this->tenantContext, '', 'branch_id', 'department_id', null);

        $rows = $query->orderByRaw("CASE WHEN status = 'closed' THEN 1 ELSE 0 END")
            ->orderByDesc('id')
            ->get()
            ->map(function (Requisition $r) {
                $r->applicants_count = (int) ($r->applicants_count ?? 0);
                $r->candidates_count = $r->applicants_count;
                $r->hired_count = (int) ($r->hired_count ?? 0);
                $r->remaining_needed = max(0, (int) $r->headcount_needed - $r->hired_count);

                return $r;
            });

        return ApiResponse::success($rows);
    }

    /** Creates a branch/department workforce requisition tied optionally to a master position. */
    public function storeRequisition(Request $request)
    {
        $tenantId = (int) $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'department_id' => ['required', 'integer', Rule::exists('departments', 'id')->where('tenant_id', $tenantId)],
            'position_id' => ['nullable', 'integer', Rule::exists('positions', 'id')->where('tenant_id', $tenantId)],
            'position_title' => ['required_without:position_id', 'nullable', 'string', 'max:180'],
            'headcount_needed' => ['required', 'integer', 'min:1', 'max:500'],
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, (int) $data['branch_id'], (int) $data['department_id'])) {
            return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki scope akses untuk cabang atau departemen tersebut.', 403);
        }

        $title = trim((string) ($data['position_title'] ?? ''));
        if (!empty($data['position_id']) && $title === '') {
            $pos = Position::where('tenant_id', $tenantId)->find($data['position_id']);
            $title = $pos ? $pos->title : 'Posisi Baru';
        }

        $req = Requisition::create([
            'tenant_id' => $tenantId,
            'branch_id' => (int) $data['branch_id'],
            'department_id' => (int) $data['department_id'],
            'position_id' => !empty($data['position_id']) ? (int) $data['position_id'] : null,
            'position_title' => $title,
            'headcount_needed' => (int) $data['headcount_needed'],
            'candidates_count' => 0,
            'stage' => 'open',
            'status' => 'open',
            'reason' => isset($data['reason']) && trim((string) $data['reason']) !== '' ? trim((string) $data['reason']) : null,
        ]);

        $this->audit->log($tenantId, $user->id, 'requisition.created', 'requisition', $req->id, null, $req->toArray());

        $req->load(['tenant:id,code,name', 'branch:id,name', 'department:id,name', 'position:id,title,code,base_salary_min']);
        $req->applicants_count = 0;
        $req->hired_count = 0;
        $req->remaining_needed = (int) $req->headcount_needed;

        return ApiResponse::success($req, [], 201);
    }

    public function trainings()
    {
        return ApiResponse::success(
            $this->scope->applyTenantOrAllFilter(TrainingCourse::query(), $this->tenantContext)->orderBy('id')->get()
        );
    }
}
