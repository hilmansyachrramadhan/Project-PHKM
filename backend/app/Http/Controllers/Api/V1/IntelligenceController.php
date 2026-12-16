<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiQueryLog;
use App\Models\AttendanceEvent;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\ImportBatch;
use App\Models\IntegrationConnection;
use App\Models\PayrollRun;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\RbacService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class IntelligenceController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private RbacService $rbac,
        private AuditLogger $audit,
    ) {}

    public function executive(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $empQuery = Employee::query();
        $this->scope->applyScope($empQuery, $user, $tenantId);
        $totalEmployees = $empQuery->count();
        $activeEmployees = (clone $empQuery)->where('status', 'active')->count();

        $attQuery = AttendanceEvent::query();
        $this->scope->applyScope($attQuery, $user, $tenantId, '', 'branch_id', null, null);
        $attTotal = $attQuery->count();
        $attPresent = (clone $attQuery)->whereIn('status', ['present', 'overtime'])->count();
        $attendanceRate = $attTotal > 0 ? round(($attPresent / $attTotal) * 100, 1) : 0.0;
        $totalOvertimeHours = round(((clone $attQuery)->sum('overtime_minutes')) / 60, 1);

        $canViewPayroll = $this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view');
        $latestPayroll = $canViewPayroll
            ? PayrollRun::where('tenant_id', $tenantId)->orderByDesc('id')->first()
            : null;
        $branchQuery = Branch::where('tenant_id', $tenantId)->withCount('employees');
        $allowedBranchIds = $this->scopedBranchIds($user, $tenantId);
        if ($allowedBranchIds !== null) {
            $branchQuery->whereIn('id', $allowedBranchIds ?: [-1]);
        }
        $branches = $branchQuery->orderByDesc('kpi_score')->get();

        $salesQuery = DB::table('daily_sales')->where('tenant_id', $tenantId);
        $otQuery = DB::table('overtime_records')->where('tenant_id', $tenantId)->where('approval_status', 'approved');
        $perfQuery = DB::table('employee_performance_records')->where('tenant_id', $tenantId);
        if ($allowedBranchIds !== null) {
            $ids = $allowedBranchIds ?: [-1];
            $salesQuery->whereIn('branch_id', $ids);
            $otQuery->whereIn('branch_id', $ids);
            $perfQuery->whereIn('branch_id', $ids);
        }

        $totalRetailSalesIdr = round((float) $salesQuery->sum('total_sales'), 2);
        $approvedOvertimeHours = round((float) $otQuery->sum('total_hours'), 1);
        $avgPerformanceScore = round((float) ($perfQuery->avg('achievement_pct') ?? 0), 1);

        return ApiResponse::success([
            'kpis' => [
                'total_employees' => $totalEmployees,
                'active_employees' => $activeEmployees,
                'attendance_rate' => $attendanceRate,
                'total_overtime_hours' => $totalOvertimeHours,
                'latest_payroll_gross' => $canViewPayroll ? ($latestPayroll?->total_gross ?? '0.00') : null,
                'latest_payroll_status' => $canViewPayroll ? ($latestPayroll?->status ?? 'none') : 'restricted',
                'branch_count' => $branches->count(),
                'total_retail_sales_idr' => $totalRetailSalesIdr,
                'approved_overtime_hours' => $approvedOvertimeHours,
                'avg_performance_score' => $avgPerformanceScore,
            ],
            'branches' => $branches,
            'metadata' => [
                'source' => 'Operational PostgreSQL/SQLite Tables (Scoped)',
                'refreshed_at' => now()->toIso8601String(),
                'note' => 'Metrik deskriptif dihitung langsung dari data transaksi dalam scope akses Anda.',
            ],
        ]);
    }

    public function operationsOverview(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allowedBranchIds = $this->scopedBranchIds($request->user(), $tenantId);

        $salesQ = DB::table('daily_sales')->where('daily_sales.tenant_id', $tenantId);
        $tasksQ = DB::table('operational_tasks')->where('operational_tasks.tenant_id', $tenantId);
        $invQ = DB::table('inventory_balances')->where('inventory_balances.tenant_id', $tenantId);
        $prQ = DB::table('purchase_requests')->where('purchase_requests.tenant_id', $tenantId);

        if ($allowedBranchIds !== null) {
            $ids = $allowedBranchIds ?: [-1];
            $salesQ->whereIn('daily_sales.branch_id', $ids);
            $tasksQ->whereIn('operational_tasks.branch_id', $ids);
            $invQ->whereIn('inventory_balances.branch_id', $ids);
            $prQ->whereIn('purchase_requests.branch_id', $ids);
        }

        return ApiResponse::success([
            'summary' => [
                'total_sales_idr' => round((float) (clone $salesQ)->sum('total_sales'), 2),
                'total_transactions' => (int) (clone $salesQ)->sum('transaction_count'),
                'open_operational_tasks' => (int) (clone $tasksQ)->where('status', '!=', 'completed')->count(),
                'inventory_units' => (int) (clone $invQ)->sum('quantity_on_hand'),
                'purchase_requests_count' => (int) (clone $prQ)->count(),
                'suppliers_count' => (int) DB::table('suppliers')->where('tenant_id', $tenantId)->count(),
                'products_count' => (int) DB::table('products')->where('tenant_id', $tenantId)->count(),
            ],
            'recent_daily_sales' => (clone $salesQ)
                ->join('branches', 'branches.id', '=', 'daily_sales.branch_id')
                ->orderByDesc('daily_sales.sales_date')
                ->limit(40)
                ->get(['daily_sales.*', 'branches.name as branch_name']),
            'operational_tasks' => (clone $tasksQ)
                ->join('branches', 'branches.id', '=', 'operational_tasks.branch_id')
                ->orderByDesc('operational_tasks.due_date')
                ->limit(40)
                ->get(['operational_tasks.*', 'branches.name as branch_name']),
        ]);
    }

    public function performance(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allowedBranchIds = $this->scopedBranchIds($request->user(), $tenantId);

        $perfQ = DB::table('employee_performance_records')
            ->join('employees', 'employees.id', '=', 'employee_performance_records.employee_id')
            ->join('branches', 'branches.id', '=', 'employee_performance_records.branch_id')
            ->where('employee_performance_records.tenant_id', $tenantId);

        if ($allowedBranchIds !== null) {
            $perfQ->whereIn('employee_performance_records.branch_id', $allowedBranchIds ?: [-1]);
        }

        return ApiResponse::success([
            'summary' => [
                'records_count' => (int) (clone $perfQ)->count(),
                'avg_achievement_pct' => round((float) ((clone $perfQ)->avg('employee_performance_records.achievement_pct') ?? 0), 1),
            ],
            'records' => (clone $perfQ)
                ->orderByDesc('employee_performance_records.evaluation_period')
                ->limit(80)
                ->get([
                    'employee_performance_records.*',
                    'employees.employee_number',
                    'employees.full_name',
                    'branches.name as branch_name',
                ]),
        ]);
    }

    public function overtime(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $allowedBranchIds = $this->scopedBranchIds($request->user(), $tenantId);

        $otQ = DB::table('overtime_records')
            ->join('employees', 'employees.id', '=', 'overtime_records.employee_id')
            ->join('branches', 'branches.id', '=', 'overtime_records.branch_id')
            ->where('overtime_records.tenant_id', $tenantId);

        if ($allowedBranchIds !== null) {
            $otQ->whereIn('overtime_records.branch_id', $allowedBranchIds ?: [-1]);
        }

        return ApiResponse::success([
            'summary' => [
                'records_count' => (int) (clone $otQ)->count(),
                'total_hours' => round((float) (clone $otQ)->sum('overtime_records.total_hours'), 1),
                'total_actual_cost' => round((float) (clone $otQ)->sum('overtime_records.actual_cost'), 2),
            ],
            'records' => (clone $otQ)
                ->orderByDesc('overtime_records.overtime_date')
                ->limit(80)
                ->get([
                    'overtime_records.*',
                    'employees.employee_number',
                    'employees.full_name',
                    'branches.name as branch_name',
                ]),
        ]);
    }

    public function documentsWorkflows(Request $request)
    {
        $tenantId = $this->tenantContext->id();

        return ApiResponse::success([
            'summary' => [
                'documents_count' => (int) DB::table('document_metadata')->where('tenant_id', $tenantId)->count(),
                'workflows_count' => (int) DB::table('workflow_instances')->where('tenant_id', $tenantId)->count(),
                'notifications_count' => (int) DB::table('notification_logs')->where('tenant_id', $tenantId)->count(),
                'candidates_count' => (int) DB::table('candidates')->where('tenant_id', $tenantId)->count(),
            ],
            'documents' => DB::table('document_metadata')
                ->where('tenant_id', $tenantId)
                ->orderByDesc('uploaded_date')
                ->limit(40)
                ->get(),
            'workflows' => DB::table('workflow_instances')
                ->where('tenant_id', $tenantId)
                ->orderByDesc('created_date')
                ->limit(40)
                ->get(),
        ]);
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

    public function integrations()
    {
        $tenantId = $this->tenantContext->id();

        return ApiResponse::success(
            IntegrationConnection::where('tenant_id', $tenantId)->orderBy('id')->get()
        );
    }

    public function syncIntegrations(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        IntegrationConnection::where('tenant_id', $tenantId)
            ->where('status', 'connected')
            ->update(['last_sync_at' => now()]);

        $this->audit->log($tenantId, $request->user()->id, 'integrations.synced_all', 'integration_connection');

        return ApiResponse::success(
            IntegrationConnection::where('tenant_id', $tenantId)->orderBy('id')->get(),
            ['synced_at' => now()->toIso8601String()]
        );
    }

    public function importBatches()
    {
        $tenantId = $this->tenantContext->id();

        return ApiResponse::success(
            ImportBatch::where('tenant_id', $tenantId)->orderByDesc('id')->get()
        );
    }

    public function stageImport(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'source_name' => ['required', 'string', 'max:150'],
            'rows' => ['required', 'array', 'min:1'],
            'rows.*.employee_number' => ['required', 'string'],
            'rows.*.full_name' => ['required', 'string'],
            'rows.*.email' => ['required', 'email'],
            'rows.*.branch_code' => ['required', 'string'],
            'rows.*.department_code' => ['required', 'string'],
        ]);

        $existingNumbers = Employee::where('tenant_id', $tenantId)->pluck('employee_number')->all();
        $valid = 0;
        $errors = [];
        $preview = [];

        foreach ($data['rows'] as $idx => $row) {
            $isDuplicate = in_array($row['employee_number'], $existingNumbers, true);
            $branch = Branch::where('tenant_id', $tenantId)->where('code', $row['branch_code'])->first();
            $rowStatus = 'valid';
            $reason = null;

            if ($isDuplicate) {
                $rowStatus = 'error';
                $reason = 'Nomor karyawan duplikat';
                $errors[] = ['row' => $idx + 1, 'reason' => $reason];
            } elseif (!$branch) {
                $rowStatus = 'error';
                $reason = 'Kode cabang tidak ditemukan';
                $errors[] = ['row' => $idx + 1, 'reason' => $reason];
            } else {
                $valid++;
            }

            $preview[] = array_merge($row, ['validation_status' => $rowStatus, 'error_reason' => $reason]);
        }

        $batch = ImportBatch::create([
            'tenant_id' => $tenantId,
            'uploaded_by_user_id' => $request->user()->id,
            'source_name' => $data['source_name'],
            'target_entity' => 'employees',
            'total_rows' => count($data['rows']),
            'valid_rows' => $valid,
            'error_rows' => count($errors),
            'status' => 'validated',
            'preview_rows' => $preview,
            'errors_summary' => $errors,
        ]);

        return ApiResponse::success($batch, [], 201);
    }

    public function commitImport(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $batch = ImportBatch::where('tenant_id', $tenantId)->find($id);
        if (!$batch) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Batch impor tidak ditemukan.', 404);
        }
        if ($batch->status === 'committed') {
            return ApiResponse::error('INVALID_STATE_TRANSITION', 'Batch impor sudah di-commit.', 409);
        }

        $inserted = 0;
        DB::transaction(function () use ($batch, $tenantId, &$inserted, $request) {
            foreach ($batch->preview_rows ?? [] as $row) {
                if (($row['validation_status'] ?? '') !== 'valid') {
                    continue;
                }
                $branch = Branch::where('tenant_id', $tenantId)->where('code', $row['branch_code'])->first();
                $dept = \App\Models\Department::where('tenant_id', $tenantId)->where('code', $row['department_code'])->first()
                    ?? \App\Models\Department::where('tenant_id', $tenantId)->first();

                if (!$branch || !$dept) {
                    continue;
                }

                Employee::create([
                    'tenant_id' => $tenantId,
                    'branch_id' => $branch->id,
                    'department_id' => $dept->id,
                    'employee_number' => $row['employee_number'],
                    'full_name' => $row['full_name'],
                    'email' => $row['email'],
                    'employment_type' => 'permanent',
                    'work_pattern' => 'fixed',
                    'status' => 'active',
                    'joined_at' => now()->toDateString(),
                    'base_salary' => 6500000,
                ]);
                $inserted++;
            }

            $batch->update(['status' => 'committed', 'committed_at' => now()]);
            $this->audit->log($tenantId, $request->user()->id, 'import.committed', 'import_batch', $batch->id, null, ['inserted' => $inserted]);
        });

        return ApiResponse::success($batch->fresh(), ['inserted_rows' => $inserted]);
    }

    public function aiAsk(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'question' => ['required', 'string', 'max:500'],
        ]);

        $start = microtime(true);
        $qLower = strtolower($data['question']);

        if (str_contains($qLower, 'lembur') || str_contains($qLower, 'overtime') || str_contains($qLower, 'terlambat')) {
            $intent = 'overtime_by_branch';
            $template = 'semantic_branch_attendance_overtime_v1';
            $attQuery = AttendanceEvent::query()
                ->select('branches.name as branch_name', DB::raw('SUM(overtime_minutes) as total_overtime_minutes'), DB::raw('COUNT(*) as event_count'))
                ->join('branches', 'branches.id', '=', 'attendance_events.branch_id');
            $this->scope->applyScope($attQuery, $user, $tenantId, 'attendance_events', 'branch_id', null, null);
            $rows = $attQuery->groupBy('branches.name')->orderByDesc('total_overtime_minutes')->get();
            $summary = 'Ringkasan lembur terverifikasi per cabang dalam scope akses Anda.';
        } elseif (str_contains($qLower, 'gaji') || str_contains($qLower, 'payroll') || str_contains($qLower, 'biaya')) {
            if (!$this->rbac->hasPermission($user, $tenantId, 'finance.payroll.view')) {
                return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki izin finance.payroll.view untuk menanyakan data penggajian.', 403);
            }
            $intent = 'payroll_cost_summary';
            $template = 'semantic_payroll_run_summary_v1';
            $rows = PayrollRun::where('tenant_id', $tenantId)
                ->orderByDesc('id')
                ->limit(5)
                ->get(['run_number', 'status', 'employee_count', 'total_gross', 'total_net']);
            $summary = 'Ringkasan periode payroll terakhir pada tenant aktif.';
        } else {
            $intent = 'headcount_by_branch';
            $template = 'semantic_headcount_by_branch_v1';
            $empQuery = Employee::query()
                ->select('branches.name as branch_name', DB::raw('COUNT(employees.id) as employee_count'))
                ->join('branches', 'branches.id', '=', 'employees.branch_id');
            $this->scope->applyScope($empQuery, $user, $tenantId, 'employees', 'branch_id', 'department_id', 'user_id');
            $rows = $empQuery->groupBy('branches.name')->orderByDesc('employee_count')->get();
            $summary = 'Distribusi jumlah karyawan terverifikasi per cabang sesuai scope Anda.';
        }

        $durationMs = (int) round((microtime(true) - $start) * 1000);

        AiQueryLog::create([
            'tenant_id' => $tenantId,
            'actor_user_id' => $user->id,
            'intent_key' => $intent,
            'question' => $data['question'],
            'sql_template_name' => $template,
            'rows_returned' => $rows->count(),
            'duration_ms' => $durationMs,
        ]);

        return ApiResponse::success([
            'intent' => $intent,
            'sql_template' => $template,
            'summary' => $summary,
            'rows' => $rows,
            'duration_ms' => $durationMs,
            'guardrail_note' => 'Dieksekusi melalui allowlisted semantic layer (read-only + RBAC data scope).',
        ]);
    }
}
