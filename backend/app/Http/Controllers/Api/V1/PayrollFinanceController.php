<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Budget;
use App\Models\Employee;
use App\Models\Expense;
use App\Models\PayrollItem;
use App\Models\PayrollPeriod;
use App\Models\PayrollRun;
use App\Models\Payslip;
use App\Models\Reimbursement;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PayrollFinanceController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private AuditLogger $audit,
    ) {}

    public function periods()
    {
        return ApiResponse::success(
            $this->scope->applyTenantOrAllFilter(PayrollPeriod::query(), $this->tenantContext)->orderByDesc('start_date')->get()
        );
    }

    public function runs(Request $request)
    {
        $runs = $this->scope->applyTenantOrAllFilter(PayrollRun::query(), $this->tenantContext)
            ->with('period:id,code,name,pay_date')
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->filter(fn (PayrollRun $r) => Gate::allows('view', $r))
            ->values();

        foreach ($runs as $r) {
            $r->setRelation(
                'items',
                PayrollItem::where('payroll_run_id', $r->id)
                    ->with('employee:id,employee_number,full_name,branch_id')
                    ->limit(15)
                    ->get()
            );
        }

        return ApiResponse::success($runs);
    }

    public function createRun(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'payroll_period_id' => ['required', 'integer', Rule::exists('payroll_periods', 'id')->where('tenant_id', $tenantId)],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (!empty($data['branch_id']) && !$this->scope->canAccessRecord($user, $tenantId, $tenantId, (int) $data['branch_id'])) {
            return ApiResponse::error('FORBIDDEN', 'Cabang di luar scope akses Anda.', 403);
        }

        $run = PayrollRun::create([
            'tenant_id' => $tenantId,
            'payroll_period_id' => $data['payroll_period_id'],
            'branch_id' => $data['branch_id'] ?? null,
            'run_number' => 'PR-'.now()->format('Ymd').'-'.strtoupper(Str::random(4)),
            'status' => 'prepared',
            'prepared_by_user_id' => $user->id,
            'notes' => $data['notes'] ?? null,
        ]);

        $this->audit->log($tenantId, $user->id, 'payroll.run.prepared', 'payroll_run', $run->id, null, $run->toArray());

        return ApiResponse::success($run->load('period'), [], 201);
    }

    public function calculateRun(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $run = PayrollRun::find($id);

        if (!$run || Gate::denies('calculate', $run)) {
            return ApiResponse::error(
                $run && $run->status === 'paid' ? 'INVALID_STATE_TRANSITION' : 'RESOURCE_NOT_FOUND',
                $run && $run->status === 'paid'
                    ? 'Payroll yang sudah dibayar tidak boleh dihitung ulang atau diedit.'
                    : 'Payroll run tidak ditemukan atau tidak dapat dihitung.',
                $run && $run->status === 'paid' ? 409 : 404
            );
        }

        if (!in_array($run->status, ['draft', 'prepared', 'calculated', 'validated'], true)) {
            return ApiResponse::error('INVALID_STATE_TRANSITION', "Status '{$run->status}' tidak dapat dihitung ulang.", 409);
        }

        $employees = Employee::where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->when($run->branch_id, fn ($q) => $q->where('branch_id', $run->branch_id))
            ->get();

        DB::transaction(function () use ($run, $employees, $tenantId, $user) {
            PayrollItem::where('payroll_run_id', $run->id)->delete();

            $totalGross = '0.00';
            $totalDeductions = '0.00';
            $totalNet = '0.00';

            foreach ($employees as $emp) {
                $base = (float) $emp->base_salary;
                $allowances = round($base * 0.15, 2);
                $overtime = $emp->work_pattern === 'shift' ? round($base * 0.08, 2) : 0.00;
                $gross = round($base + $allowances + $overtime, 2);
                $tax = round($gross * 0.05, 2);
                $bpjs = round($base * 0.03, 2);
                $net = round($gross - $tax - $bpjs, 2);

                $anomalies = [];
                if (empty($emp->npwp)) {
                    $anomalies[] = 'Belum memiliki NPWP';
                }

                PayrollItem::create([
                    'tenant_id' => $tenantId,
                    'payroll_run_id' => $run->id,
                    'employee_id' => $emp->id,
                    'base_salary' => $base,
                    'allowances' => $allowances,
                    'overtime_pay' => $overtime,
                    'gross_pay' => $gross,
                    'tax_pph21' => $tax,
                    'bpjs_deduction' => $bpjs,
                    'net_pay' => $net,
                    'anomalies' => $anomalies ?: null,
                ]);

                $totalGross = number_format((float) $totalGross + $gross, 2, '.', '');
                $totalDeductions = number_format((float) $totalDeductions + $tax + $bpjs, 2, '.', '');
                $totalNet = number_format((float) $totalNet + $net, 2, '.', '');
            }

            $run->update([
                'status' => 'calculated',
                'employee_count' => $employees->count(),
                'total_gross' => $totalGross,
                'total_deductions' => $totalDeductions,
                'total_net' => $totalNet,
                'calculated_by_user_id' => $user->id,
                'calculated_at' => now(),
            ]);

            $this->audit->log($tenantId, $user->id, 'payroll.run.calculated', 'payroll_run', $run->id, null, [
                'employee_count' => $employees->count(),
                'total_gross' => $totalGross,
                'total_net' => $totalNet,
            ]);
        });

        return ApiResponse::success($run->fresh(['period', 'items.employee:id,employee_number,full_name']));
    }

    public function approveRun(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $run = PayrollRun::find($id);

        if (!$run || !$this->scope->canAccessRecord($user, $tenantId, $run->tenant_id, $run->branch_id)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Payroll run tidak ditemukan.', 404);
        }

        if ($run->calculated_by_user_id === $user->id || $run->prepared_by_user_id === $user->id) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Separation of Duties: pembuat atau penghitung payroll tidak boleh menyetujui run yang sama.',
                403
            );
        }

        if (Gate::denies('approve', $run)) {
            return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki izin menyetujui payroll run ini.', 403);
        }

        if (!in_array($run->status, ['calculated', 'validated'], true)) {
            return ApiResponse::error('INVALID_STATE_TRANSITION', 'Payroll run harus berstatus calculated/validated sebelum disetujui.', 409);
        }

        $before = $run->toArray();
        $run->update([
            'status' => 'approved',
            'validated_by_user_id' => $run->validated_by_user_id ?? $user->id,
            'approved_by_user_id' => $user->id,
            'approved_at' => now(),
        ]);

        $this->audit->log($tenantId, $user->id, 'payroll.run.approved', 'payroll_run', $run->id, $before, $run->toArray(), $request->input('reason'));

        return ApiResponse::success($run->fresh(['period', 'items.employee:id,employee_number,full_name']));
    }

    public function payRun(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $run = PayrollRun::with(['period', 'items'])->find($id);

        if (!$run || Gate::denies('pay', $run)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Payroll run tidak ditemukan atau Anda tidak berwenang membayar.', 404);
        }

        $data = $request->validate([
            'idempotency_key' => ['required', 'string', 'max:100'],
        ]);

        if ($run->status === 'paid') {
            if ($run->payment_idempotency_key === $data['idempotency_key']) {
                return ApiResponse::success($run, ['idempotent_replay' => true]);
            }

            return ApiResponse::error('DUPLICATE_RESOURCE', 'Payroll run ini sudah dibayar.', 409);
        }

        if ($run->status !== 'approved') {
            return ApiResponse::error('INVALID_STATE_TRANSITION', 'Payroll run harus berstatus approved sebelum diproses pembayarannya.', 409);
        }

        $before = $run->toArray();

        DB::transaction(function () use ($run, $data, $tenantId, $user, $before) {
            $run->update([
                'status' => 'paid',
                'paid_by_user_id' => $user->id,
                'paid_at' => now(),
                'payment_idempotency_key' => $data['idempotency_key'],
                'payment_reference' => 'PAY-'.now()->format('YmdHis').'-'.$run->id,
            ]);

            foreach ($run->items as $item) {
                Payslip::firstOrCreate(
                    ['tenant_id' => $tenantId, 'payroll_run_id' => $run->id, 'employee_id' => $item->employee_id],
                    [
                        'payroll_item_id' => $item->id,
                        'slip_number' => 'SLP-'.$run->period->code.'-'.str_pad((string) $item->employee_id, 4, '0', STR_PAD_LEFT),
                        'period_label' => $run->period->name,
                        'net_pay' => $item->net_pay,
                        'distribution_status' => 'pending',
                    ]
                );
            }

            $this->audit->log($tenantId, $user->id, 'payroll.run.paid', 'payroll_run', $run->id, $before, $run->toArray());
        });

        return ApiResponse::success($run->fresh(['period', 'items.employee:id,employee_number,full_name']));
    }

    public function payslips(Request $request)
    {
        $slips = $this->scope->applyTenantOrAllFilter(Payslip::query(), $this->tenantContext)
            ->with(['employee:id,employee_number,full_name,branch_id,department_id,user_id', 'item'])
            ->orderByDesc('id')
            ->limit(150)
            ->get()
            ->filter(fn (Payslip $slip) => Gate::allows('view', $slip))
            ->values();

        return ApiResponse::success($slips);
    }

    public function distributePayslips(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $updated = Payslip::where('tenant_id', $tenantId)
            ->where('distribution_status', 'pending')
            ->update(['distribution_status' => 'sent', 'released_at' => now()]);

        $this->audit->log($tenantId, $request->user()->id, 'payslips.distributed', 'payslip', null, null, ['released_count' => $updated]);

        return ApiResponse::success(['released_count' => $updated]);
    }

    public function budgets()
    {
        return ApiResponse::success([
            'budgets' => $this->scope->applyTenantOrAllFilter(Budget::query(), $this->tenantContext)->get(),
            'expenses' => $this->scope->applyTenantOrAllFilter(Expense::query(), $this->tenantContext)->orderByDesc('id')->get(),
        ]);
    }

    public function createExpense(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'category' => ['required', 'string', 'max:80'],
            'title' => ['required', 'string', 'max:150'],
            'amount' => ['required', 'numeric', 'min:1'],
            'expense_date' => ['required', 'date'],
        ]);

        $expense = Expense::create(array_merge($data, [
            'tenant_id' => $tenantId,
            'submitted_by_user_id' => $request->user()->id,
            'reference_no' => 'EXP-'.strtoupper(Str::random(6)),
            'status' => 'submitted',
        ]));

        $this->audit->log($tenantId, $request->user()->id, 'expense.submitted', 'expense', $expense->id, null, $expense->toArray());

        return ApiResponse::success($expense, [], 201);
    }

    public function reviewExpense(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $expense = Expense::where('tenant_id', $tenantId)->find($id);
        if (!$expense || !$this->scope->canAccessRecord($user, $tenantId, $expense->tenant_id, $expense->branch_id)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Pengajuan biaya tidak ditemukan.', 404);
        }

        $data = $request->validate(['decision' => ['required', Rule::in(['approved', 'rejected'])]]);
        if ($expense->submitted_by_user_id === $user->id && $data['decision'] === 'approved') {
            return ApiResponse::error('FORBIDDEN', 'Pemohon biaya tidak boleh menyetujui pengajuannya sendiri.', 403);
        }

        $before = $expense->toArray();
        $expense->update(['status' => $data['decision'], 'approved_by_user_id' => $user->id]);
        $this->audit->log($tenantId, $user->id, 'expense.'.$data['decision'], 'expense', $expense->id, $before, $expense->toArray());

        return ApiResponse::success($expense);
    }

    public function exportRun(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $run = PayrollRun::with(['period', 'items.employee:id,employee_number,full_name'])->find($id);
        if (!$run || Gate::denies('view', $run)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Payroll run tidak ditemukan.', 404);
        }

        $lines = ["run_number,period,employee_number,full_name,base_salary,allowances,overtime_pay,gross_pay,tax_pph21,bpjs_deduction,net_pay"];
        foreach ($run->items as $it) {
            $lines[] = implode(',', [
                $run->run_number,
                '"'.($run->period?->name ?? '').'"',
                $it->employee?->employee_number ?? '',
                '"'.($it->employee?->full_name ?? '').'"',
                $it->base_salary,
                $it->allowances,
                $it->overtime_pay,
                $it->gross_pay,
                $it->tax_pph21,
                $it->bpjs_deduction,
                $it->net_pay,
            ]);
        }

        $this->audit->log($tenantId, $request->user()->id, 'payroll.run.exported', 'payroll_run', $run->id);

        return response(implode("\n", $lines), 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"payroll-{$run->run_number}.csv\"",
        ]);
    }

    public function reimbursements(Request $request)
    {
        $query = Reimbursement::query()->with('employee:id,employee_number,full_name');
        $this->scope->applyReadContextScope($query, $request->user(), $this->tenantContext, '', 'branch_id', null, null);

        return ApiResponse::success($query->orderByDesc('id')->get());
    }

    public function financialReports()
    {
        $allTenants = $this->tenantContext->isAllTenantsScope();
        $tenantId = $this->tenantContext->id();
        $totalPayrollPaid = (float) $this->scope->applyTenantOrAllFilter(PayrollRun::query(), $this->tenantContext)->where('status', 'paid')->sum('total_gross');
        $totalBudgetAllocated = (float) $this->scope->applyTenantOrAllFilter(Budget::query(), $this->tenantContext)->sum('allocated_amount');
        $totalBudgetSpent = (float) $this->scope->applyTenantOrAllFilter(Budget::query(), $this->tenantContext)->sum('actual_spent');
        $totalExpenses = (float) $this->scope->applyTenantOrAllFilter(Expense::query(), $this->tenantContext)->sum('amount');

        return ApiResponse::success([
            'tenant_id' => $allTenants ? null : $tenantId,
            'labor_cost_paid_idr' => $totalPayrollPaid,
            'budget_allocated_idr' => $totalBudgetAllocated,
            'budget_actual_spent_idr' => $totalBudgetSpent,
            'operating_expenses_idr' => $totalExpenses,
            'note' => 'Laporan biaya tenaga kerja & anggaran (MVP non-GL; lihat Bab 7.7).',
        ]);
    }
}
