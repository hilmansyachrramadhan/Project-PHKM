<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Budget;
use App\Models\Department;
use App\Models\Employee;
use App\Models\IntegrationConnection;
use App\Models\LeaveType;
use App\Models\PayrollPeriod;
use App\Models\PayrollRun;
use App\Models\Position;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Models\UserDataScope;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class ImportMasterDataset extends Command
{
    protected $signature = 'wf360:import-master-dataset {--path= : Path ke folder workforce360_dummy_dataset}';
    protected $description = 'Impor penuh seluruh dataset PT Nusantara Retail Sejahtera (1 tahun penuh) ke database aplikasi';

    public function handle(): int
    {
        $root = $this->option('path') ?: dirname(base_path()).'/workforce360_dummy_dataset';
        if (!is_dir($root)) {
            $this->error("Folder dataset tidak ditemukan: {$root}");
            return self::FAILURE;
        }

        DB::connection()->disableQueryLog();
        $this->info("Mengimpor penuh dataset dari: {$root}");

        DB::transaction(function () use ($root) {
            $tenant = Tenant::where('code', 'NUSANTARA')->first() ?? Tenant::first();
            $tenant->update(['name' => 'PT Nusantara Retail Sejahtera', 'industry' => 'Retail']);
            $tenantId = $tenant->id;

            foreach ([
                'ds_branch_monthly_performance', 'ds_workforce_demand_history',
                'notification_logs', 'workflow_instances', 'document_metadata',
                'financial_transactions', 'vendor_payments', 'purchase_requests',
                'candidates', 'employee_performance_records', 'overtime_records',
                'daily_sales', 'operational_tasks', 'inventory_balances', 'products', 'suppliers',
                'payslips', 'payroll_items', 'payroll_runs', 'payroll_periods',
                'reimbursements', 'expenses', 'budgets',
                'shift_assignments', 'leave_requests', 'leave_balances', 'leave_types',
                'attendance_events', 'employee_assignments', 'employees',
                'requisitions', 'positions', 'departments', 'branches',
                'integration_connections', 'prediction_runs',
            ] as $table) {
                DB::table($table)->where('tenant_id', $tenantId)->delete();
            }

            $now = now()->toDateTimeString();

            // 1. Organization
            $kpiByBranchCode = [];
            foreach ($this->readCsv("{$root}/13_data_science/branch_performance_analysis.csv") as $row) {
                if ($row['month'] === '2026-12') {
                    $kpiByBranchCode[$row['branch_id']] = (float) $row['productivity_index'];
                }
            }

            $branchMap = [];
            foreach ($this->readCsv("{$root}/01_organization/branches.csv") as $row) {
                $b = Branch::create([
                    'tenant_id' => $tenantId, 'code' => $row['branch_id'], 'name' => $row['branch_name'],
                    'city' => $row['city'], 'region' => $row['province'],
                    'kpi_score' => $kpiByBranchCode[$row['branch_id']] ?? 85.0, 'status' => $row['status'],
                ]);
                $branchMap[$row['branch_id']] = $b->id;
            }

            $deptMap = [];
            foreach ($this->readCsv("{$root}/01_organization/departments.csv") as $row) {
                $d = Department::create([
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap['BR-01'] ?? null,
                    'code' => $row['department_id'], 'name' => $row['department_name'], 'status' => $row['status'],
                ]);
                $deptMap[$row['department_id']] = $d->id;
            }

            $posMap = [];
            foreach ($this->readCsv("{$root}/01_organization/job_positions.csv") as $row) {
                $bench = (float) $row['benchmark_base_salary'];
                $p = Position::create([
                    'tenant_id' => $tenantId, 'department_id' => $deptMap[$row['department_id']] ?? null,
                    'code' => $row['position_id'], 'title' => $row['position_title'],
                    'job_family' => $row['default_schedule_type'], 'job_level' => $row['job_level'],
                    'headcount_target' => 35, 'base_salary_min' => round($bench * 0.9, 2),
                    'base_salary_max' => round($bench * 1.15, 2), 'status' => 'active',
                ]);
                $posMap[$row['position_id']] = $p->id;
            }

            // 2. Employees (1,050) + Employee Assignments (initial + transfers + promotions)
            $empRows = [];
            $empBranchMap = [];
            $empDeptMap = [];
            $empJoinMap = [];
            foreach ($this->readCsv("{$root}/02_employees/employees.csv") as $row) {
                $et = match ($row['employment_type_id']) {
                    'ET-CONT', 'ET-PART' => 'contract',
                    'ET-SHIFT' => 'shift',
                    default => 'permanent',
                };
                $wp = $row['work_schedule_type'] === 'office_5d' ? 'fixed' : 'shift';
                $bid = $branchMap[$row['branch_id']];
                $did = $deptMap[$row['department_id']];
                $empBranchMap[$row['employee_id']] = $bid;
                $empDeptMap[$row['employee_id']] = $did;
                $empJoinMap[$row['employee_id']] = $row['join_date'];

                $empRows[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $bid, 'department_id' => $did,
                    'position_id' => $posMap[$row['position_id']] ?? null,
                    'employee_number' => $row['employee_id'], 'full_name' => $row['full_name'],
                    'email' => $row['company_email'], 'phone' => $row['phone_number'],
                    'employment_type' => $et, 'work_pattern' => $wp,
                    'status' => $row['employment_status'], 'joined_at' => $row['join_date'],
                    'base_salary' => (float) $row['base_salary'], 'npwp' => $row['simulated_npwp'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('employees', $empRows, 60);
            $empIdMap = Employee::where('tenant_id', $tenantId)->pluck('id', 'employee_number')->all();

            $adminUserId = User::where('email', 'superadmin@nusantara.co.id')->value('id');
            $assignRows = [];
            foreach ($empRows as $er) {
                $assignRows[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $empIdMap[$er['employee_number']],
                    'branch_id' => $er['branch_id'], 'department_id' => $er['department_id'],
                    'position_id' => $er['position_id'], 'effective_date' => $er['joined_at'],
                    'reason' => 'Penempatan awal', 'changed_by_user_id' => $adminUserId,
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            foreach ($this->readCsv("{$root}/11_recruitment/employee_transfers.csv") as $row) {
                $eid = $empIdMap[$row['employee_id']] ?? null;
                if (!$eid) continue;
                $assignRows[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid,
                    'branch_id' => $branchMap[$row['to_branch_id']] ?? $empBranchMap[$row['employee_id']],
                    'department_id' => $empDeptMap[$row['employee_id']], 'position_id' => null,
                    'effective_date' => $row['effective_date'], 'reason' => $row['reason'],
                    'changed_by_user_id' => $adminUserId, 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('employee_assignments', $assignRows, 60);

            // 3. RBAC Demo Scopes + 120 CSV Users
            if ($hrJkt = User::where('email', 'hr.jakarta@nusantara.co.id')->first()) {
                UserDataScope::where('user_id', $hrJkt->id)->where('tenant_id', $tenantId)->delete();
                UserDataScope::create(['user_id' => $hrJkt->id, 'tenant_id' => $tenantId, 'scope_type' => 'branch', 'scope_id' => $branchMap['BR-01']]);
                UserDataScope::create(['user_id' => $hrJkt->id, 'tenant_id' => $tenantId, 'scope_type' => 'branch', 'scope_id' => $branchMap['BR-02']]);
            }
            if ($hrBdg = User::where('email', 'hr.bandung@nusantara.co.id')->first()) {
                UserDataScope::where('user_id', $hrBdg->id)->where('tenant_id', $tenantId)->delete();
                UserDataScope::create(['user_id' => $hrBdg->id, 'tenant_id' => $tenantId, 'scope_type' => 'branch', 'scope_id' => $branchMap['BR-04']]);
            }

            $roleIds = Role::pluck('id', 'name')->all();
            $scopeCsvMap = [];
            foreach ($this->readCsv("{$root}/03_users_and_rbac/user_data_scopes.csv") as $row) {
                $scopeCsvMap[$row['user_id']] = [$row['scope_type'], $row['scope_target_id']];
            }
            $preHashed = Hash::make('password123');
            foreach ($this->readCsv("{$root}/03_users_and_rbac/users.csv") as $row) {
                if (User::where('email', $row['email'])->exists()) continue;
                $u = User::create([
                    'name' => $row['full_name'], 'email' => $row['email'],
                    'password' => $preHashed, 'status' => $row['status'],
                ]);
                DB::table('user_tenant_memberships')->insert([
                    'user_id' => $u->id, 'tenant_id' => $tenantId, 'status' => $row['status'],
                    'is_default' => true, 'created_at' => $now, 'updated_at' => $now,
                ]);
                $mappedRole = match ($row['role_id']) {
                    'ROL-01' => $roleIds['platform_superadmin'],
                    'ROL-02' => $roleIds['tenant_superadmin'],
                    'ROL-03', 'ROL-04', 'ROL-07', 'ROL-08', 'ROL-09' => $roleIds['hr'],
                    'ROL-05', 'ROL-06' => $roleIds['finance'],
                    default => $roleIds['hr'],
                };
                DB::table('user_roles')->insert([
                    'user_id' => $u->id, 'role_id' => $mappedRole, 'tenant_id' => $tenantId,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
                [$st, $target] = $scopeCsvMap[$row['user_id']] ?? ['tenant', null];
                $scopeType = match ($st) {
                    'branch' => 'branch',
                    'department' => 'department',
                    'assigned_records' => 'assigned',
                    default => 'tenant',
                };
                $scopeId = match ($scopeType) {
                    'branch' => $branchMap[$target] ?? null,
                    'department' => $deptMap[$target] ?? null,
                    default => null,
                };
                UserDataScope::create(['user_id' => $u->id, 'tenant_id' => $tenantId, 'scope_type' => $scopeType, 'scope_id' => $scopeId]);
            }

            // 4. Leave Types, Leave Balances (1,050), & Leave Requests (1,345)
            $ltMap = [];
            foreach ([
                ['annual_leave', 'Cuti Tahunan', 12, false],
                ['sick_leave', 'Izin Sakit', 14, true],
                ['maternity_leave', 'Cuti Melahirkan', 90, false],
                ['paternity_leave', 'Cuti Ayah', 2, false],
                ['unpaid_leave', 'Cuti Tanpa Upah', 30, true],
                ['emergency_leave', 'Izin Darurat', 5, false],
                ['special_leave', 'Cuti Khusus', 5, false],
            ] as [$code, $name, $quota, $neg]) {
                $lt = LeaveType::create(['tenant_id' => $tenantId, 'code' => $code, 'name' => $name, 'annual_quota' => $quota, 'allow_negative' => $neg]);
                $ltMap[$code] = $lt->id;
            }

            $usedAnnualByEmp = [];
            $leaveBatch = [];
            foreach ($this->readCsv("{$root}/04_hr/leave_requests.csv") as $row) {
                $eid = $empIdMap[$row['employee_id']] ?? null;
                if (!$eid) continue;
                $st = $row['approval_status'] === 'pending' ? 'submitted' : $row['approval_status'];
                if ($st === 'approved' && $row['leave_type'] === 'annual_leave') {
                    $usedAnnualByEmp[$eid] = ($usedAnnualByEmp[$eid] ?? 0) + (float) $row['total_days'];
                }
                $leaveBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid,
                    'branch_id' => $empBranchMap[$row['employee_id']],
                    'department_id' => $empDeptMap[$row['employee_id']],
                    'leave_type_id' => $ltMap[$row['leave_type']] ?? reset($ltMap),
                    'start_date' => $row['start_date'], 'end_date' => $row['end_date'],
                    'days_count' => (float) $row['total_days'], 'reason' => $row['reason'],
                    'status' => $st, 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('leave_requests', $leaveBatch, 60);

            $balBatch = [];
            foreach ($empIdMap as $eid) {
                $balBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'leave_type_id' => $ltMap['annual_leave'],
                    'year' => 2026, 'entitled_days' => 12, 'used_days' => min(12, $usedAnnualByEmp[$eid] ?? 0),
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('leave_balances', $balBatch, 60);

            // 5. Full-Year Attendance (non-rest/non-holiday) & Full-Year Shift Schedules (non-rest)
            $attBatch = [];
            foreach ($this->readCsv("{$root}/05_attendance/attendance_records.csv") as $row) {
                if (in_array($row['attendance_status'], ['rest_day', 'holiday'], true)) continue;
                $eid = $empIdMap[$row['employee_id']] ?? null;
                if (!$eid) continue;
                $otMins = (int) $row['overtime_minutes'];
                $st = match ($row['attendance_status']) {
                    'late' => 'late',
                    'absent', 'sick' => 'absent',
                    'approved_leave', 'unpaid_leave' => 'leave',
                    default => $otMins > 0 ? 'overtime' : 'present',
                };
                $attBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'branch_id' => $branchMap[$row['branch_id']],
                    'event_date' => $row['attendance_date'], 'check_in_time' => $row['actual_check_in'] ?: null,
                    'check_out_time' => $row['actual_check_out'] ?: null, 'status' => $st,
                    'late_minutes' => (int) $row['late_minutes'], 'overtime_minutes' => $otMins,
                    'source' => $row['attendance_source'], 'idempotency_key' => $row['attendance_id'],
                    'notes' => $row['remarks'] ?: null, 'created_at' => $now, 'updated_at' => $now,
                ];
                if (count($attBatch) >= 60) {
                    DB::table('attendance_events')->insert($attBatch);
                    $attBatch = [];
                }
            }
            if ($attBatch !== []) DB::table('attendance_events')->insert($attBatch);

            $shiftBatch = [];
            foreach ($this->readCsv("{$root}/04_hr/shift_schedules.csv") as $row) {
                if ($row['schedule_status'] === 'rest_day') continue;
                $eid = $empIdMap[$row['employee_id']] ?? null;
                if (!$eid) continue;
                $shiftBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'branch_id' => $branchMap[$row['branch_id']],
                    'shift_date' => $row['schedule_date'], 'shift_code' => $row['shift_id'],
                    'start_time' => $row['scheduled_start'], 'end_time' => $row['scheduled_end'],
                    'status' => 'published', 'version' => 1, 'created_at' => $now, 'updated_at' => $now,
                ];
                if (count($shiftBatch) >= 60) {
                    DB::table('shift_assignments')->insert($shiftBatch);
                    $shiftBatch = [];
                }
            }
            if ($shiftBatch !== []) DB::table('shift_assignments')->insert($shiftBatch);

            // 6. Overtime Records (2,587)
            $otBatch = [];
            foreach ($this->readCsv("{$root}/04_hr/overtime_records.csv") as $row) {
                $eid = $empIdMap[$row['employee_id']] ?? null;
                if (!$eid) continue;
                $otBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'branch_id' => $branchMap[$row['branch_id']],
                    'overtime_code' => $row['overtime_id'], 'overtime_date' => $row['overtime_date'],
                    'start_time' => $row['start_time'], 'end_time' => $row['end_time'],
                    'total_hours' => (float) $row['total_hours'], 'overtime_type' => $row['overtime_type'],
                    'approval_status' => $row['approval_status'], 'estimated_cost' => (float) $row['estimated_overtime_cost'],
                    'actual_cost' => (float) $row['actual_overtime_cost'], 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('overtime_records', $otBatch, 60);

            // 7. Payroll 12 Months + All Payslips for Nov 2026
            $fin1 = User::where('email', 'finance@nusantara.co.id')->first();
            $fin2 = User::where('email', 'finance.approver@nusantara.co.id')->first();
            $hrU = User::where('email', 'hr.jakarta@nusantara.co.id')->first();

            $payrollByMonth = [];
            foreach ($this->readCsv("{$root}/06_payroll/payroll_records.csv") as $row) {
                $payrollByMonth[$row['payroll_period']][] = $row;
            }
            $periodNames = [
                '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
                '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
                '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
            ];
            foreach ($periodNames as $mm => $mName) {
                $mmStr = str_pad((string) $mm, 2, '0', STR_PAD_LEFT);
                $ym = "2026-{$mmStr}";
                $rows = $payrollByMonth[$ym] ?? [];
                $isDec = $mmStr === '12';
                $period = PayrollPeriod::create([
                    'tenant_id' => $tenantId, 'code' => $ym, 'name' => "{$mName} 2026",
                    'start_date' => "{$ym}-01", 'end_date' => date('Y-m-t', strtotime("{$ym}-01")),
                    'pay_date' => "{$ym}-25", 'status' => $isDec ? 'open' : 'closed',
                ]);
                $totGross = array_sum(array_map(fn ($r) => (float) $r['gross_salary'], $rows));
                $totDed = array_sum(array_map(fn ($r) => (float) $r['total_deductions'], $rows));
                $totNet = array_sum(array_map(fn ($r) => (float) $r['net_salary'], $rows));
                $run = PayrollRun::create([
                    'tenant_id' => $tenantId, 'payroll_period_id' => $period->id, 'run_number' => "PR-2026{$mmStr}-001",
                    'status' => $isDec ? 'calculated' : 'paid', 'employee_count' => count($rows),
                    'total_gross' => round($totGross, 2), 'total_deductions' => round($totDed, 2), 'total_net' => round($totNet, 2),
                    'prepared_by_user_id' => $hrU?->id, 'calculated_by_user_id' => $fin1?->id,
                    'approved_by_user_id' => $isDec ? null : $fin2?->id, 'paid_by_user_id' => $isDec ? null : $fin2?->id,
                    'calculated_at' => now(), 'approved_at' => $isDec ? null : now(), 'paid_at' => $isDec ? null : now(),
                    'payment_idempotency_key' => $isDec ? null : "IMPORT-{$ym}",
                    'payment_reference' => $isDec ? null : "PAY-2026{$mmStr}25",
                ]);
                $itemBatch = [];
                foreach ($rows as $r) {
                    $eid = $empIdMap[$r['employee_id']] ?? null;
                    if (!$eid) continue;
                    $itemBatch[] = [
                        'tenant_id' => $tenantId, 'payroll_run_id' => $run->id, 'employee_id' => $eid,
                        'base_salary' => (float) $r['base_salary'], 'allowances' => (float) $r['total_allowances'],
                        'overtime_pay' => (float) $r['total_overtime'], 'gross_pay' => (float) $r['gross_salary'],
                        'tax_pph21' => (float) $r['tax_deduction'],
                        'bpjs_deduction' => (float) $r['social_security_deduction'] + (float) $r['insurance_deduction'],
                        'net_pay' => (float) $r['net_salary'], 'created_at' => $now, 'updated_at' => $now,
                    ];
                }
                $this->insertChunks('payroll_items', $itemBatch, 60);

                if ($mmStr === '11') {
                    $slips = [];
                    foreach (DB::table('payroll_items')->where('payroll_run_id', $run->id)->get() as $it) {
                        $slips[] = [
                            'tenant_id' => $tenantId, 'payroll_run_id' => $run->id, 'payroll_item_id' => $it->id,
                            'employee_id' => $it->employee_id, 'slip_number' => "SLP-202611-{$it->employee_id}",
                            'period_label' => 'November 2026', 'net_pay' => $it->net_pay,
                            'distribution_status' => 'sent', 'released_at' => $now, 'created_at' => $now, 'updated_at' => $now,
                        ];
                    }
                    $this->insertChunks('payslips', $slips, 60);
                }
            }

            // 8. Full Finance (budgets, all 360 expenses, all 240 reimbursements, purchase_requests, vendor_payments, financial_transactions)
            foreach ($this->readCsv("{$root}/07_finance/branch_budgets.csv") as $row) {
                Budget::create([
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$row['branch_id']] ?? null,
                    'fiscal_year' => 2026, 'name' => "Anggaran Cabang {$row['branch_id']}",
                    'allocated_amount' => (float) $row['allocated_amount'],
                    'committed_amount' => round((float) $row['actual_spent'] * 1.04, 2),
                    'actual_spent' => (float) $row['actual_spent'], 'status' => $row['status'],
                ]);
            }

            $expBatch = [];
            foreach ($this->readCsv("{$root}/07_finance/operational_expenses.csv") as $row) {
                $expBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$row['branch_id']] ?? null,
                    'submitted_by_user_id' => $fin1?->id ?? 1, 'category' => $row['category'],
                    'title' => "{$row['category']} ({$row['branch_id']})", 'amount' => (float) $row['amount'],
                    'expense_date' => $row['expense_date'], 'reference_no' => $row['reference_no'],
                    'status' => $row['status'], 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('expenses', $expBatch, 60);

            $rmbBatch = [];
            foreach ($this->readCsv("{$root}/07_finance/employee_reimbursements.csv") as $row) {
                $eid = $empIdMap[$row['employee_id']] ?? null;
                if (!$eid) continue;
                $rmbBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'branch_id' => $branchMap[$row['branch_id']],
                    'category' => $row['category'], 'title' => "{$row['category']} ({$row['employee_id']})",
                    'amount' => (float) $row['amount'], 'claim_date' => $row['claim_date'],
                    'receipt_reference' => $row['reimbursement_id'], 'status' => $row['status'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('reimbursements', $rmbBatch, 60);

            $prBatch = [];
            foreach ($this->readCsv("{$root}/07_finance/purchase_requests.csv") as $row) {
                $prBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$row['branch_id']],
                    'request_code' => $row['purchase_request_id'], 'request_date' => $row['request_date'],
                    'category' => $row['category'], 'amount' => (float) $row['amount'], 'status' => $row['status'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('purchase_requests', $prBatch, 60);

            $vpBatch = [];
            foreach ($this->readCsv("{$root}/07_finance/vendor_payments.csv") as $row) {
                $vpBatch[] = [
                    'tenant_id' => $tenantId, 'payment_code' => $row['payment_id'],
                    'purchase_request_code' => $row['purchase_request_id'], 'supplier_code' => $row['supplier_id'],
                    'payment_date' => $row['payment_date'], 'amount' => (float) $row['amount'], 'status' => $row['status'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('vendor_payments', $vpBatch, 60);

            $ftBatch = [];
            foreach ($this->readCsv("{$root}/07_finance/financial_transactions.csv") as $row) {
                $ftBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$row['branch_id']],
                    'transaction_code' => $row['transaction_id'], 'reference_code' => $row['reference_id'],
                    'transaction_date' => $row['transaction_date'], 'category' => $row['category'],
                    'amount' => (float) $row['amount'], 'status' => $row['status'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('financial_transactions', $ftBatch, 60);

            // 9. Retail Operations, Sales (4,380), Performance (11k+), Recruitment, Documents/Workflow
            $this->insertChunks('suppliers', array_map(fn ($r) => [
                'tenant_id' => $tenantId, 'code' => $r['supplier_id'], 'name' => $r['supplier_name'],
                'city' => $r['city'], 'status' => $r['status'], 'created_at' => $now, 'updated_at' => $now,
            ], iterator_to_array($this->readCsv("{$root}/08_operations/suppliers.csv"))), 60);

            $this->insertChunks('products', array_map(fn ($r) => [
                'tenant_id' => $tenantId, 'code' => $r['product_id'], 'category_code' => $r['category_id'],
                'name' => $r['product_name'], 'unit_price' => (float) $r['unit_price'], 'unit_cost' => (float) $r['unit_cost'],
                'supplier_code' => $r['supplier_id'], 'created_at' => $now, 'updated_at' => $now,
            ], iterator_to_array($this->readCsv("{$root}/08_operations/products.csv"))), 60);

            $this->insertChunks('inventory_balances', array_map(fn ($r) => [
                'tenant_id' => $tenantId, 'branch_id' => $branchMap[$r['branch_id']],
                'balance_code' => $r['balance_id'], 'inventory_item_code' => $r['inventory_item_id'],
                'quantity_on_hand' => (int) $r['quantity_on_hand'], 'as_of_date' => $r['as_of_date'],
                'created_at' => $now, 'updated_at' => $now,
            ], iterator_to_array($this->readCsv("{$root}/08_operations/inventory_balances.csv"))), 60);

            $taskBatch = [];
            foreach ($this->readCsv("{$root}/08_operations/operational_tasks.csv") as $r) {
                $eid = $empIdMap[$r['assigned_employee_id']] ?? null;
                if (!$eid) continue;
                $taskBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$r['branch_id']], 'employee_id' => $eid,
                    'task_code' => $r['task_id'], 'title' => $r['title'], 'due_date' => $r['due_date'],
                    'status' => $r['status'], 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('operational_tasks', $taskBatch, 60);

            $salesBatch = [];
            foreach ($this->readCsv("{$root}/09_sales/daily_sales.csv") as $r) {
                $salesBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$r['branch_id']],
                    'sales_date' => $r['sales_date'], 'transaction_count' => (int) $r['transaction_count'],
                    'customer_volume' => (int) $r['customer_volume'], 'total_sales' => (float) $r['total_sales'],
                    'is_promo' => (bool) ((int) $r['is_promo']), 'created_at' => $now, 'updated_at' => $now,
                ];
                if (count($salesBatch) >= 60) {
                    DB::table('daily_sales')->insert($salesBatch);
                    $salesBatch = [];
                }
            }
            if ($salesBatch !== []) DB::table('daily_sales')->insert($salesBatch);

            $perfBatch = [];
            foreach ($this->readCsv("{$root}/10_performance/employee_performance.csv") as $r) {
                $eid = $empIdMap[$r['employee_id']] ?? null;
                if (!$eid) continue;
                $perfBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'branch_id' => $branchMap[$r['branch_id']],
                    'evaluation_period' => $r['evaluation_period'], 'kpi_code' => $r['kpi_id'],
                    'target_value' => (float) $r['target_value'], 'actual_value' => (float) $r['actual_value'],
                    'achievement_pct' => (float) $r['achievement_percentage'], 'status' => $r['evaluation_status'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
                if (count($perfBatch) >= 60) {
                    DB::table('employee_performance_records')->insert($perfBatch);
                    $perfBatch = [];
                }
            }
            if ($perfBatch !== []) DB::table('employee_performance_records')->insert($perfBatch);

            foreach ($this->readCsv("{$root}/11_recruitment/job_openings.csv") as $row) {
                DB::table('requisitions')->insert([
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$row['branch_id']],
                    'department_id' => reset($deptMap), 'position_title' => "Rekrutmen {$row['position_id']}",
                    'headcount_needed' => (int) $row['headcount_needed'], 'candidates_count' => (int) $row['headcount_needed'] * 4,
                    'stage' => $row['status'] === 'open' ? 'interview' : 'closed',
                    'status' => $row['status'] === 'open' ? 'active' : 'closed',
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }

            $candBatch = [];
            foreach ($this->readCsv("{$root}/11_recruitment/candidates.csv") as $r) {
                $candBatch[] = [
                    'tenant_id' => $tenantId, 'candidate_code' => $r['candidate_id'], 'full_name' => $r['full_name'],
                    'email' => $r['email'], 'education' => $r['education'], 'status' => $r['status'],
                    'hired_employee_id' => $empIdMap[$r['hired_employee_id']] ?? null,
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('candidates', $candBatch, 60);

            $docBatch = [];
            foreach ($this->readCsv("{$root}/12_documents_and_workflows/document_metadata.csv") as $r) {
                $eid = $empIdMap[$r['employee_id']] ?? null;
                if (!$eid) continue;
                $docBatch[] = [
                    'tenant_id' => $tenantId, 'employee_id' => $eid, 'document_code' => $r['document_id'],
                    'doc_type' => $r['doc_type'], 'file_name' => $r['file_name'], 'storage_tier' => $r['storage_tier'],
                    'uploaded_date' => $r['uploaded_date'], 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('document_metadata', $docBatch, 60);

            $this->insertChunks('workflow_instances', array_map(fn ($r) => [
                'tenant_id' => $tenantId, 'instance_code' => $r['instance_id'], 'workflow_def_code' => $r['workflow_def_id'],
                'status' => $r['status'], 'created_date' => $r['created_date'], 'created_at' => $now, 'updated_at' => $now,
            ], iterator_to_array($this->readCsv("{$root}/12_documents_and_workflows/workflow_instances.csv"))), 60);

            $this->insertChunks('notification_logs', array_map(fn ($r) => [
                'tenant_id' => $tenantId, 'notification_code' => $r['notification_id'], 'event_type' => $r['event_type'],
                'delivery_status' => $r['delivery_status'], 'sent_date' => $r['sent_date'], 'created_at' => $now, 'updated_at' => $now,
            ], iterator_to_array($this->readCsv("{$root}/12_documents_and_workflows/notification_logs.csv"))), 60);

            foreach ($this->readCsv("{$root}/14_audit_and_integrations/integration_logs.csv") as $row) {
                IntegrationConnection::create([
                    'tenant_id' => $tenantId, 'provider' => $row['provider'], 'category' => $row['domain'],
                    'status' => $row['status'], 'last_sync_at' => now(), 'records_synced' => (int) $row['records_synced'],
                    'sync_frequency' => 'Harian',
                ]);
            }

            // 10. Data Science Warehouse Tables (4,380 + 144)
            $dsDemBatch = [];
            foreach ($this->readCsv("{$root}/13_data_science/workforce_demand_forecasting.csv") as $r) {
                $dsDemBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$r['branch_id']], 'record_date' => $r['date'],
                    'month' => (int) $r['month'], 'daily_sales' => (float) $r['daily_sales'],
                    'transaction_count' => (int) $r['transaction_count'], 'customer_volume' => (int) $r['customer_volume'],
                    'scheduled_employee_count' => (int) $r['scheduled_employee_count'],
                    'actual_employee_count' => (int) $r['actual_employee_count'],
                    'absent_employee_count' => (int) $r['absent_employee_count'],
                    'overtime_hours' => (float) $r['overtime_hours'], 'workload_index' => (float) $r['workload_index'],
                    'target_staff_required' => (int) $r['target_staff_required'], 'created_at' => $now, 'updated_at' => $now,
                ];
                if (count($dsDemBatch) >= 60) {
                    DB::table('ds_workforce_demand_history')->insert($dsDemBatch);
                    $dsDemBatch = [];
                }
            }
            if ($dsDemBatch !== []) DB::table('ds_workforce_demand_history')->insert($dsDemBatch);

            $dsBpBatch = [];
            foreach ($this->readCsv("{$root}/13_data_science/branch_performance_analysis.csv") as $r) {
                $dsBpBatch[] = [
                    'tenant_id' => $tenantId, 'branch_id' => $branchMap[$r['branch_id']], 'month' => $r['month'],
                    'total_employees' => (int) $r['total_employees'], 'sales_total' => (float) $r['sales_total'],
                    'transaction_count' => (int) $r['transaction_count'], 'absence_rate' => (float) $r['absence_rate'],
                    'overtime_hours' => (float) $r['overtime_hours'], 'labor_cost' => (float) $r['labor_cost'],
                    'productivity_index' => (float) $r['productivity_index'],
                    'customer_service_score' => (float) $r['customer_service_score'],
                    'created_at' => $now, 'updated_at' => $now,
                ];
            }
            $this->insertChunks('ds_branch_monthly_performance', $dsBpBatch, 60);

            AuditLog::create([
                'tenant_id' => $tenantId, 'actor_user_id' => $adminUserId,
                'action' => 'dataset.full_master_imported', 'resource_type' => 'tenant',
                'resource_id' => (string) $tenantId,
                'after_data' => ['employees' => count($empRows), 'branches' => count($branchMap), 'leaves' => count($leaveBatch)],
                'reason' => 'Impor penuh seluruh domain dataset PT Nusantara Retail Sejahtera (1 tahun)',
            ]);
        });

        $this->info('Impor penuh selesai.');
        return self::SUCCESS;
    }

    private function insertChunks(string $table, array $rows, int $chunkSize = 60): void
    {
        foreach (array_chunk($rows, $chunkSize) as $chunk) {
            DB::table($table)->insert($chunk);
        }
    }

    private function readCsv(string $path, ?int $limit = null): \Generator
    {
        if (!file_exists($path)) return;
        $handle = fopen($path, 'r');
        $headers = fgetcsv($handle);
        if (!$headers) {
            fclose($handle);
            return;
        }
        $headers[0] = preg_replace('/^\xEF\xBB\xBF/', '', $headers[0]);
        $yielded = 0;
        while (($data = fgetcsv($handle)) !== false) {
            if (count($data) === count($headers)) {
                yield array_combine($headers, $data);
                $yielded++;
                if ($limit !== null && $yielded >= $limit) break;
            }
        }
        fclose($handle);
    }
}
