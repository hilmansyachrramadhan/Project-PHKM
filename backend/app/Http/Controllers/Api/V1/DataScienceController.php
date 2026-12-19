<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AttendanceEvent;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\ModelRegistry;
use App\Models\PayrollRun;
use App\Models\PredictionRun;
use App\Services\AuditLogger;
use App\Services\DataScienceClient;
use App\Services\DataScopeService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DataScienceController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private DataScienceClient $dsClient,
        private AuditLogger $audit,
    ) {}

    public function workforceForecast(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allTenants = $this->tenantContext->isAllTenantsScope();
        $targetTenantIds = $allTenants ? $this->scope->activeTenantIds() : [$tenantId];
        $branchIds = $allTenants
            ? collect($this->buildAllTenantsBranchesPayload())->pluck('branch_id')->all()
            : collect($this->buildScopedBranchesPayload($request->user(), $tenantId))->pluck('branch_id')->all();

        $history = empty($branchIds) ? [] : DB::table('ds_workforce_demand_history')
            ->whereIn('tenant_id', $targetTenantIds)
            ->whereIn('branch_id', $branchIds)
            ->selectRaw('month, SUM(daily_sales) as total_sales, SUM(transaction_count) as transactions, ROUND(CAST(AVG(workload_index) AS numeric), 2) as avg_workload_index, ROUND(CAST(AVG(target_staff_required) AS numeric), 1) as avg_target_staff')
            ->groupBy('month')
            ->orderBy('month')
            ->get()
            ->all();

        return $this->runDsEndpoint($request, '/v1/forecast/workforce', 'workforce_demand', [
            'horizon_months' => min(max((int) $request->input('horizon_months', 4), 1), 6),
            'region' => $request->input('region') ?: null,
        ], false, ['historical_demand' => $history]);
    }

    public function payrollForecast(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allTenants = $this->tenantContext->isAllTenantsScope();
        if ($allTenants) {
            $latestRunIds = PayrollRun::whereIn('tenant_id', $this->scope->activeTenantIds())
                ->selectRaw('MAX(id) as id')
                ->groupBy('tenant_id')
                ->pluck('id')
                ->all();
            $latestGross = (float) (empty($latestRunIds) ? 0 : PayrollRun::whereIn('id', $latestRunIds)->sum('total_gross'));
        } else {
            $latestGross = (float) (PayrollRun::where('tenant_id', $tenantId)->orderByDesc('id')->value('total_gross') ?? 0);
        }

        return $this->runDsEndpoint($request, '/v1/forecast/payroll', 'payroll_cost', [
            'horizon_months' => min(max((int) $request->input('horizon_months', 4), 1), 6),
            'region' => $request->input('region') ?: null,
            'historical_payroll_total' => $latestGross,
        ]);
    }

    public function anomalies(Request $request)
    {
        return $this->runDsEndpoint($request, '/v1/anomaly-detection', 'anomaly_detection');
    }

    public function turnoverRisk(Request $request)
    {
        return $this->runDsEndpoint($request, '/v1/predictions/turnover_risk', 'turnover_risk', [
            'horizon_days' => (int) $request->input('horizon_days', 90),
        ], true);
    }

    public function productivityForecast(Request $request)
    {
        return $this->runDsEndpoint($request, '/v1/predictions/productivity_forecast', 'productivity_forecast', [
            'horizon_days' => min(max((int) $request->input('horizon_days', 90), 30), 180),
            'region' => $request->input('region') ?: null,
        ]);
    }

    public function branchPerformance(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allTenants = $this->tenantContext->isAllTenantsScope();
        $targetTenantIds = $allTenants ? $this->scope->activeTenantIds() : [$tenantId];
        $branchIds = $allTenants
            ? collect($this->buildAllTenantsBranchesPayload())->pluck('branch_id')->all()
            : collect($this->buildScopedBranchesPayload($request->user(), $tenantId))->pluck('branch_id')->all();

        $monthlyPerf = empty($branchIds) ? [] : DB::table('ds_branch_monthly_performance')
            ->join('branches', 'branches.id', '=', 'ds_branch_monthly_performance.branch_id')
            ->when($allTenants, fn ($q) => $q->join('tenants', 'tenants.id', '=', 'ds_branch_monthly_performance.tenant_id'))
            ->whereIn('ds_branch_monthly_performance.tenant_id', $targetTenantIds)
            ->whereIn('ds_branch_monthly_performance.branch_id', $branchIds)
            ->orderBy('ds_branch_monthly_performance.month')
            ->orderBy('branches.name')
            ->limit(150)
            ->get([
                'ds_branch_monthly_performance.month',
                'ds_branch_monthly_performance.branch_id',
                DB::raw($allTenants ? "('[' || tenants.code || '] ' || branches.name) as branch_name" : 'branches.name as branch_name'),
                'ds_branch_monthly_performance.sales_total',
                'ds_branch_monthly_performance.productivity_index',
                'ds_branch_monthly_performance.customer_service_score',
                'ds_branch_monthly_performance.absence_rate',
            ])
            ->all();

        return $this->runDsEndpoint($request, '/v1/predictions/branch_performance', 'branch_performance', [
            'horizon_days' => min(max((int) $request->input('horizon_days', 90), 30), 180),
            'region' => $request->input('region') ?: null,
        ], false, ['historical_monthly_performance' => $monthlyPerf]);
    }

    public function segmentation(Request $request)
    {
        if ($request->boolean('all_tenants') && !$this->tenantContext->isCrossTenantPlatformAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Hanya platform_superadmin yang dapat menjalankan segmentasi seluruh PT.', 403);
        }

        $allTenants = $request->boolean('all_tenants') || $this->tenantContext->isAllTenantsScope();
        if ($allTenants) {
            $tenantId = $this->tenantContext->id();
            $empRows = $this->buildAllTenantsEmployeesPayload();
            $payload = [
                'tenant_id' => $tenantId,
                'n_clusters' => min(max((int) $request->input('n_clusters', 4), 2), 6),
                'branches' => $this->buildAllTenantsBranchesPayload(),
                'employees' => $empRows,
            ];
            try {
                $dsResult = $this->dsClient->post('/v1/segmentation', $payload);
            } catch (\Throwable $e) {
                return ApiResponse::error('INTEGRATION_FAILED', 'Layanan Python Data Science Engine belum merespons: '.$e->getMessage(), 503);
            }
            $dsResult['tenant_scope'] = 'Seluruh PT (Konsolidasi)';
            return ApiResponse::success($dsResult);
        }

        return $this->runDsEndpoint($request, '/v1/segmentation', 'workforce_segmentation', [
            'n_clusters' => min(max((int) $request->input('n_clusters', 4), 2), 6),
        ], true);
    }

    public function dataWarehouse(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $allTenants = $this->tenantContext->isAllTenantsScope();

        $empQuery = Employee::query();
        if (!$allTenants) {
            $this->scope->applyScope($empQuery, $user, $tenantId);
        }
        $empCount = $empQuery->count();

        $attQuery = AttendanceEvent::query();
        if (!$allTenants) {
            $this->scope->applyScope($attQuery, $user, $tenantId, '', 'branch_id', null, null);
        }
        $attCount = $attQuery->count();
        $warehouseDemandCount = DB::table('ds_workforce_demand_history')
            ->when(!$allTenants, fn ($q) => $q->where('tenant_id', $tenantId))
            ->count();
        $warehouseBranchCount = DB::table('ds_branch_monthly_performance')
            ->when(!$allTenants, fn ($q) => $q->where('tenant_id', $tenantId))
            ->count();

        $models = ModelRegistry::when(!$allTenants, fn ($q) => $q->where(fn ($mq) => $mq->whereNull('tenant_id')->orWhere('tenant_id', $tenantId)))
            ->orderBy('id')
            ->get();

        $recentPredictions = PredictionRun::when(!$allTenants, fn ($q) => $q->where('tenant_id', $tenantId))
            ->orderByDesc('id')
            ->limit(6)
            ->get(['id', 'job_id', 'model_key', 'model_version', 'status', 'created_at']);

        return ApiResponse::success([
            'layers' => [
                ['layer' => 'Bronze (Raw Layer)', 'records' => $attCount + $empCount, 'status' => 'active', 'freshness' => 'Real-time'],
                ['layer' => 'Silver (Cleaned Layer)', 'records' => $empCount + $attCount, 'status' => 'validated', 'freshness' => '5 menit'],
                ['layer' => 'Gold (Warehouse & Analytics Mart)', 'records' => $warehouseDemandCount + $warehouseBranchCount + $recentPredictions->count(), 'status' => 'ready', 'freshness' => '15 menit'],
            ],
            'features' => [
                ['name' => 'overtime_hours_month', 'entity' => 'employee', 'dtype' => 'float64', 'models' => 'turnover_risk, workforce_segmentation', 'ttl' => '1 jam'],
                ['name' => 'branch_kpi_momentum', 'entity' => 'branch', 'dtype' => 'float64', 'models' => 'branch_performance, anomaly_detection', 'ttl' => '6 jam'],
                ['name' => 'payroll_gross_baseline', 'entity' => 'tenant', 'dtype' => 'decimal(18,2)', 'models' => 'payroll_cost', 'ttl' => '24 jam'],
            ],
            'models' => $models,
            'recent_predictions' => $recentPredictions,
        ]);
    }

    public function models(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allTenants = $this->tenantContext->isAllTenantsScope();
        try {
            $remote = $this->dsClient->get('/v1/models');
            $models = $remote['models'] ?? [];
        } catch (\Throwable) {
            $models = ModelRegistry::when(!$allTenants, fn ($q) => $q->where(fn ($mq) => $mq->whereNull('tenant_id')->orWhere('tenant_id', $tenantId)))
                ->orderBy('id')
                ->get()
                ->toArray();
        }

        return ApiResponse::success([
            'models' => $models,
            'recent_runs' => PredictionRun::when(!$allTenants, fn ($q) => $q->where('tenant_id', $tenantId))
                ->orderByDesc('id')
                ->limit(10)
                ->get(['id', 'job_id', 'model_key', 'model_version', 'status', 'created_at']),
        ]);
    }

    public function retrainModel(Request $request, string $modelKey)
    {
        $tenantId = $this->tenantContext->id();
        $result = $this->dsClient->post('/v1/training-jobs', [
            'tenant_id' => $tenantId,
            'model_key' => $modelKey,
            'requested_by' => $request->user()->email,
        ]);

        if (($result['status'] ?? '') === 'completed' && !empty($result['model'])) {
            ModelRegistry::where('model_key', $modelKey)->update([
                'drift_psi' => $result['model']['drift_psi'],
                'last_trained_at' => now(),
            ]);
        }

        $this->audit->log($tenantId, $request->user()->id, 'ds.model.retrained', 'model_registry', $modelKey, null, $result);

        return ApiResponse::success($result);
    }

    private function runDsEndpoint(Request $request, string $dsPath, string $modelKey, array $extraPayload = [], bool $includeEmployees = false, array $warehouseContext = [])
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $allTenants = $this->tenantContext->isAllTenantsScope();

        $branchesPayload = $allTenants
            ? $this->buildAllTenantsBranchesPayload()
            : $this->buildScopedBranchesPayload($user, $tenantId);
        $payload = array_merge([
            'tenant_id' => $tenantId,
            'branches' => $branchesPayload,
        ], $extraPayload);

        if ($includeEmployees) {
            $payload['employees'] = $allTenants
                ? $this->buildAllTenantsEmployeesPayload()
                : $this->buildScopedEmployeesPayload($user, $tenantId);
        }

        try {
            $dsResult = $this->dsClient->post($dsPath, $payload);
        } catch (\Throwable $e) {
            return ApiResponse::error('INTEGRATION_FAILED', 'Layanan Python Data Science Engine belum merespons: '.$e->getMessage(), 503);
        }

        $meta = $dsResult['metadata'] ?? [];
        PredictionRun::create([
            'tenant_id' => $tenantId,
            'requested_by_user_id' => $user->id,
            'job_id' => $meta['job_id'] ?? ('ds-'.uniqid()),
            'model_key' => $modelKey,
            'model_version' => $meta['model_version'] ?? '1.0.0',
            'dataset_reference' => $meta['dataset_reference'] ?? "tenant-{$tenantId}",
            'status' => 'completed',
            'results' => $dsResult,
            'metadata' => $meta,
        ]);

        if (!empty($warehouseContext)) {
            $dsResult = array_merge($dsResult, $warehouseContext);
        }

        return ApiResponse::success($dsResult);
    }

    private function buildScopedBranchesPayload($user, int $tenantId): array
    {
        $branchQuery = Branch::query()->where('tenant_id', $tenantId);
        $scopes = $this->scope->scopesFor($user, $tenantId);
        if (!$scopes->contains('scope_type', 'tenant')) {
            $branchIds = $scopes->where('scope_type', 'branch')->pluck('scope_id')->filter()->values();
            if ($branchIds->isEmpty()) {
                return [];
            }
            $branchQuery->whereIn('id', $branchIds);
        }

        $branches = $branchQuery->withCount('employees')->get();

        $attByBranch = AttendanceEvent::where('tenant_id', $tenantId)
            ->selectRaw("branch_id, COALESCE(SUM(overtime_minutes), 0) as ot_mins, SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late_cnt, COUNT(*) as total_cnt")
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $payrollByBranch = Employee::where('tenant_id', $tenantId)
            ->selectRaw('branch_id, COALESCE(SUM(base_salary), 0) as payroll_sum')
            ->groupBy('branch_id')
            ->pluck('payroll_sum', 'branch_id');

        return $branches->map(function (Branch $b) use ($attByBranch, $payrollByBranch) {
            $att = $attByBranch->get($b->id);
            $otMins = (float) ($att->ot_mins ?? 0);
            $lateCnt = (int) ($att->late_cnt ?? 0);
            $totalCnt = max((int) ($att->total_cnt ?? 0), 1);
            $payrollSum = (float) ($payrollByBranch->get($b->id) ?? 0);

            return [
                'branch_id' => $b->id,
                'branch_name' => $b->name,
                'city' => $b->city,
                'region' => $b->region,
                'headcount' => max((int) $b->employees_count, 1),
                'kpi_score' => (float) $b->kpi_score,
                'overtime_minutes' => $otMins,
                'late_events' => $lateCnt,
                'attendance_rate' => round(max(60.0, 100.0 - ($lateCnt / $totalCnt) * 100.0), 1),
                'monthly_payroll_idr' => $payrollSum,
            ];
        })->values()->all();
    }

    private function buildAllTenantsBranchesPayload(): array
    {
        $tenants = DB::table('tenants')->where('status', 'active')->pluck('code', 'id');
        $branches = Branch::query()
            ->whereIn('tenant_id', $tenants->keys())
            ->withCount('employees')
            ->orderBy('tenant_id')
            ->orderBy('id')
            ->get();

        $attByBranch = AttendanceEvent::whereIn('tenant_id', $tenants->keys())
            ->selectRaw("branch_id, COALESCE(SUM(overtime_minutes), 0) as ot_mins, SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late_cnt, COUNT(*) as total_cnt")
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $payrollByBranch = Employee::whereIn('tenant_id', $tenants->keys())
            ->selectRaw('branch_id, COALESCE(SUM(base_salary), 0) as payroll_sum')
            ->groupBy('branch_id')
            ->pluck('payroll_sum', 'branch_id');

        return $branches->map(function (Branch $b) use ($attByBranch, $payrollByBranch, $tenants) {
            $att = $attByBranch->get($b->id);
            $otMins = (float) ($att->ot_mins ?? 0);
            $lateCnt = (int) ($att->late_cnt ?? 0);
            $totalCnt = max((int) ($att->total_cnt ?? 0), 1);
            $tCode = $tenants->get($b->tenant_id, "PT{$b->tenant_id}");

            return [
                'branch_id' => $b->id,
                'branch_name' => "[{$tCode}] {$b->name}",
                'city' => $b->city,
                'region' => $b->region,
                'headcount' => max((int) $b->employees_count, 1),
                'kpi_score' => (float) $b->kpi_score,
                'overtime_minutes' => $otMins,
                'late_events' => $lateCnt,
                'attendance_rate' => round(max(60.0, 100.0 - ($lateCnt / $totalCnt) * 100.0), 1),
                'monthly_payroll_idr' => (float) ($payrollByBranch->get($b->id) ?? 0),
            ];
        })->values()->all();
    }

    private function buildScopedEmployeesPayload($user, int $tenantId): array
    {
        $empQuery = Employee::query()->with('branch:id,name,kpi_score');
        $this->scope->applyScope($empQuery, $user, $tenantId);

        $attByEmp = AttendanceEvent::where('tenant_id', $tenantId)
            ->selectRaw("employee_id, COALESCE(SUM(overtime_minutes), 0) as ot_mins, SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late_cnt")
            ->groupBy('employee_id')
            ->get()
            ->keyBy('employee_id');

        return $empQuery->get()->map(function (Employee $e) use ($attByEmp) {
            $att = $attByEmp->get($e->id);
            $otMins = (float) ($att->ot_mins ?? 0);
            $lateCnt = (int) ($att->late_cnt ?? 0);
            $tenureMonths = $e->joined_at ? max(1, (int) $e->joined_at->diffInMonths(now())) : 12;

            return [
                'employee_id' => $e->id,
                'full_name' => $e->full_name,
                'branch_name' => $e->branch?->name ?? '-',
                'tenure_months' => (float) $tenureMonths,
                'overtime_hours_month' => round($otMins / 60.0, 2),
                'late_count' => $lateCnt,
                'kpi_score' => (float) ($e->branch?->kpi_score ?? 85.0),
                'base_salary' => (float) $e->base_salary,
                'work_pattern' => $e->work_pattern,
            ];
        })->values()->all();
    }

    private function buildAllTenantsEmployeesPayload(): array
    {
        $tenants = DB::table('tenants')->where('status', 'active')->orderBy('id')->get(['id', 'code']);
        $tenantCodes = $tenants->pluck('code', 'id');
        $employees = collect();
        foreach ($tenants as $t) {
            $batch = Employee::query()
                ->where('tenant_id', $t->id)
                ->with('branch:id,name,kpi_score')
                ->whereIn('status', ['active', 'probation'])
                ->orderBy('id')
                ->limit(25)
                ->get();
            $employees = $employees->merge($batch);
        }

        $empIds = $employees->pluck('id')->all();
        $attByEmp = empty($empIds) ? collect() : AttendanceEvent::whereIn('employee_id', $empIds)
            ->selectRaw("employee_id, COALESCE(SUM(overtime_minutes), 0) as ot_mins, SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late_cnt")
            ->groupBy('employee_id')
            ->get()
            ->keyBy('employee_id');

        return $employees->map(function (Employee $e) use ($attByEmp, $tenantCodes) {
            $att = $attByEmp->get($e->id);
            $otMins = (float) ($att->ot_mins ?? 0);
            $lateCnt = (int) ($att->late_cnt ?? 0);
            $tenureMonths = $e->joined_at ? max(1, (int) $e->joined_at->diffInMonths(now())) : 12;
            $tCode = $tenantCodes[$e->tenant_id] ?? "PT{$e->tenant_id}";

            return [
                'employee_id' => $e->id,
                'full_name' => $e->full_name,
                'branch_name' => "[{$tCode}] " . ($e->branch?->name ?? '-'),
                'tenure_months' => (float) $tenureMonths,
                'overtime_hours_month' => round($otMins / 60.0, 2),
                'late_count' => $lateCnt,
                'kpi_score' => (float) ($e->branch?->kpi_score ?? 85.0),
                'base_salary' => (float) $e->base_salary,
                'work_pattern' => $e->work_pattern,
            ];
        })->values()->all();
    }
}
