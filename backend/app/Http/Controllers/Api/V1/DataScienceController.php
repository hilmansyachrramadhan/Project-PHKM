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
        return $this->runDsEndpoint($request, '/v1/forecast/workforce', 'workforce_demand', [
            'horizon_months' => min(max((int) $request->input('horizon_months', 4), 1), 6),
            'region' => $request->input('region') ?: null,
        ]);
    }

    public function payrollForecast(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $latestGross = (float) (PayrollRun::where('tenant_id', $tenantId)->orderByDesc('id')->value('total_gross') ?? 0);

        return $this->runDsEndpoint($request, '/v1/forecast/payroll', 'payroll_cost', [
            'horizon_months' => min(max((int) $request->input('horizon_months', 4), 1), 6),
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
            'horizon_days' => 90,
        ]);
    }

    public function branchPerformance(Request $request)
    {
        return $this->runDsEndpoint($request, '/v1/predictions/branch_performance', 'branch_performance', [
            'horizon_days' => 90,
        ]);
    }

    public function segmentation(Request $request)
    {
        return $this->runDsEndpoint($request, '/v1/segmentation', 'workforce_segmentation', [
            'n_clusters' => min(max((int) $request->input('n_clusters', 4), 2), 6),
        ], true);
    }

    public function dataWarehouse(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $empQuery = Employee::query();
        $this->scope->applyScope($empQuery, $user, $tenantId);
        $empCount = $empQuery->count();

        $attQuery = AttendanceEvent::query();
        $this->scope->applyScope($attQuery, $user, $tenantId, '', 'branch_id', null, null);
        $attCount = $attQuery->count();

        $models = ModelRegistry::where(fn ($q) => $q->whereNull('tenant_id')->orWhere('tenant_id', $tenantId))
            ->orderBy('id')
            ->get();

        $recentPredictions = PredictionRun::where('tenant_id', $tenantId)
            ->orderByDesc('id')
            ->limit(6)
            ->get(['id', 'job_id', 'model_key', 'model_version', 'status', 'created_at']);

        return ApiResponse::success([
            'layers' => [
                ['layer' => 'Bronze (Raw Layer)', 'records' => $attCount + $empCount, 'status' => 'active', 'freshness' => 'Real-time'],
                ['layer' => 'Silver (Cleaned Layer)', 'records' => $empCount + $attCount, 'status' => 'validated', 'freshness' => '5 menit'],
                ['layer' => 'Gold (Warehouse & Analytics Mart)', 'records' => $recentPredictions->count() + $empCount, 'status' => 'ready', 'freshness' => '15 menit'],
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
        try {
            $remote = $this->dsClient->get('/v1/models');
            $models = $remote['models'] ?? [];
        } catch (\Throwable) {
            $models = ModelRegistry::where(fn ($q) => $q->whereNull('tenant_id')->orWhere('tenant_id', $tenantId))
                ->orderBy('id')
                ->get()
                ->toArray();
        }

        return ApiResponse::success([
            'models' => $models,
            'recent_runs' => PredictionRun::where('tenant_id', $tenantId)->orderByDesc('id')->limit(10)->get(['id', 'job_id', 'model_key', 'model_version', 'status', 'created_at']),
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

    private function runDsEndpoint(Request $request, string $dsPath, string $modelKey, array $extraPayload = [], bool $includeEmployees = false)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $branchesPayload = $this->buildScopedBranchesPayload($user, $tenantId);
        $payload = array_merge([
            'tenant_id' => $tenantId,
            'branches' => $branchesPayload,
        ], $extraPayload);

        if ($includeEmployees) {
            $payload['employees'] = $this->buildScopedEmployeesPayload($user, $tenantId);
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

        return $branches->map(function (Branch $b) use ($tenantId) {
            $att = AttendanceEvent::where('tenant_id', $tenantId)->where('branch_id', $b->id);
            $otMins = (float) (clone $att)->sum('overtime_minutes');
            $lateCnt = (int) (clone $att)->where('status', 'late')->count();
            $payrollSum = (float) Employee::where('tenant_id', $tenantId)->where('branch_id', $b->id)->sum('base_salary');

            return [
                'branch_id' => $b->id,
                'branch_name' => $b->name,
                'city' => $b->city,
                'region' => $b->region,
                'headcount' => max((int) $b->employees_count, 1),
                'kpi_score' => (float) $b->kpi_score,
                'overtime_minutes' => $otMins,
                'late_events' => $lateCnt,
                'attendance_rate' => $lateCnt > 0 ? 88.0 : 96.0,
                'monthly_payroll_idr' => $payrollSum,
            ];
        })->values()->all();
    }

    private function buildScopedEmployeesPayload($user, int $tenantId): array
    {
        $empQuery = Employee::query()->with('branch:id,name,kpi_score');
        $this->scope->applyScope($empQuery, $user, $tenantId);

        return $empQuery->get()->map(function (Employee $e) use ($tenantId) {
            $otMins = (float) AttendanceEvent::where('tenant_id', $tenantId)->where('employee_id', $e->id)->sum('overtime_minutes');
            $lateCnt = (int) AttendanceEvent::where('tenant_id', $tenantId)->where('employee_id', $e->id)->where('status', 'late')->count();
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
}
