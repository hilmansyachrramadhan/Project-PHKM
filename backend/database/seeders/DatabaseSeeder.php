<?php

namespace Database\Seeders;

use App\Models\AttendanceEvent;
use App\Models\Branch;
use App\Models\Budget;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAssignment;
use App\Models\Expense;
use App\Models\ImportBatch;
use App\Models\IntegrationConnection;
use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\ModelRegistry;
use App\Models\PayrollItem;
use App\Models\PayrollPeriod;
use App\Models\PayrollRun;
use App\Models\Payslip;
use App\Models\Permission;
use App\Models\Position;
use App\Models\Reimbursement;
use App\Models\Requisition;
use App\Models\Role;
use App\Models\ShiftAssignment;
use App\Models\Tenant;
use App\Models\TrainingCourse;
use App\Models\User;
use App\Models\UserDataScope;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $permissionsSpec = [
            ['hr.employee.view', 'hr', 'employee', 'view', 'Melihat daftar dan detail karyawan dalam scope'],
            ['hr.employee.create', 'hr', 'employee', 'create', 'Menambah karyawan baru'],
            ['hr.employee.update', 'hr', 'employee', 'update', 'Mengubah data karyawan dalam scope'],
            ['hr.employee.delete', 'hr', 'employee', 'delete', 'Mengarsipkan atau menonaktifkan karyawan'],
            ['hr.compensation.view', 'hr', 'compensation', 'view', 'Melihat komponen gaji referensi HR'],
            ['hr.organization.view', 'hr', 'organization', 'view', 'Melihat cabang, departemen, dan posisi'],
            ['hr.organization.manage', 'hr', 'organization', 'manage', 'Mengelola struktur organisasi dan posisi'],
            ['hr.recruitment.view', 'hr', 'recruitment', 'view', 'Melihat requisition dan kandidat'],
            ['hr.recruitment.manage', 'hr', 'recruitment', 'manage', 'Mengelola proses rekrutmen'],
            ['hr.attendance.view', 'hr', 'attendance', 'view', 'Melihat rekap kehadiran dan lembur'],
            ['hr.attendance.manage', 'hr', 'attendance', 'manage', 'Mengelola data absensi'],
            ['hr.attendance.correct', 'hr', 'attendance', 'correct', 'Mengajukan atau mencatat koreksi absensi'],
            ['hr.schedule.view', 'hr', 'schedule', 'view', 'Melihat kalender dan jadwal shift'],
            ['hr.schedule.manage', 'hr', 'schedule', 'manage', 'Membuat draft jadwal kerja'],
            ['hr.schedule.publish', 'hr', 'schedule', 'publish', 'Memublikasikan jadwal kerja'],
            ['hr.leave.view', 'hr', 'leave', 'view', 'Melihat dan mengajukan cuti'],
            ['hr.leave.review', 'hr', 'leave', 'review', 'Meninjau pengajuan cuti'],
            ['hr.leave.approve', 'hr', 'leave', 'approve', 'Menyetujui atau menolak pengajuan cuti'],
            ['hr.performance.view', 'hr', 'performance', 'view', 'Melihat evaluasi dan KPI karyawan'],
            ['hr.performance.manage', 'hr', 'performance', 'manage', 'Mengelola target dan siklus kinerja'],
            ['hr.training.view', 'hr', 'training', 'view', 'Melihat katalog pelatihan dan sertifikasi'],
            ['hr.training.manage', 'hr', 'training', 'manage', 'Mengelola program pelatihan'],
            ['finance.payroll.view', 'finance', 'payroll', 'view', 'Melihat data periode dan ringkasan payroll'],
            ['finance.payroll.prepare', 'finance', 'payroll', 'prepare', 'Menyiapkan data sumber dan draft payroll run'],
            ['finance.payroll.calculate', 'finance', 'payroll', 'calculate', 'Menghitung komponen gaji, pajak, dan potongan'],
            ['finance.payroll.approve', 'finance', 'payroll', 'approve', 'Menyetujui payroll run yang sudah dihitung'],
            ['finance.payroll.pay', 'finance', 'payroll', 'pay', 'Memproses pembayaran dan merilis slip gaji'],
            ['finance.payroll.export', 'finance', 'payroll', 'export', 'Mengekspor laporan penggajian'],
            ['finance.budget.view', 'finance', 'budget', 'view', 'Melihat anggaran dan realisasi'],
            ['finance.budget.manage', 'finance', 'budget', 'manage', 'Mengelola alokasi dan revisi anggaran'],
            ['finance.expense.view', 'finance', 'expense', 'view', 'Melihat pengajuan biaya'],
            ['finance.expense.create', 'finance', 'expense', 'create', 'Mengajukan biaya operasional'],
            ['finance.expense.approve', 'finance', 'expense', 'approve', 'Menyetujui pengeluaran'],
            ['finance.report.view', 'finance', 'report', 'view', 'Melihat laporan keuangan dan biaya tenaga kerja'],
            ['analytics.dashboard.view', 'analytics', 'dashboard', 'view', 'Melihat dashboard BI dan analitik scoped'],
            ['admin.user.view', 'admin', 'user', 'view', 'Melihat daftar pengguna dan status akses'],
            ['admin.user.manage', 'admin', 'user', 'manage', 'Menambah, menonaktifkan, dan mengatur role pengguna'],
            ['admin.role.view', 'admin', 'role', 'view', 'Melihat daftar role dan jumlah pengguna'],
            ['admin.role.manage', 'admin', 'role', 'manage', 'Mengubah matriks permission role'],
            ['admin.permission.view', 'admin', 'permission', 'view', 'Melihat katalog permission granular'],
            ['admin.audit.view', 'admin', 'audit', 'view', 'Melihat riwayat audit log sistem'],
            ['admin.system.manage', 'admin', 'system', 'manage', 'Mengelola integrasi dan konfigurasi platform'],
        ];

        $permIds = [];
        foreach ($permissionsSpec as [$name, $module, $resource, $action, $desc]) {
            $perm = Permission::create([
                'name' => $name,
                'module' => $module,
                'resource' => $resource,
                'action' => $action,
                'description' => $desc,
            ]);
            $permIds[$name] = $perm->id;
        }

        // Roles
        $roleHr = Role::create([
            'tenant_id' => null,
            'name' => 'hr',
            'display_name' => 'HR Manager / Specialist',
            'description' => 'Mengelola data karyawan, organisasi, absensi, cuti, jadwal, rekrutmen, dan persiapan data payroll.',
            'is_system' => true,
        ]);

        $roleFinance = Role::create([
            'tenant_id' => null,
            'name' => 'finance',
            'display_name' => 'Finance & Payroll',
            'description' => 'Mengelola kalkulasi, persetujuan, dan pembayaran payroll, anggaran, serta laporan keuangan.',
            'is_system' => true,
        ]);

        $roleTenantAdmin = Role::create([
            'tenant_id' => null,
            'name' => 'tenant_superadmin',
            'display_name' => 'Tenant Superadmin',
            'description' => 'Administrator penuh untuk satu perusahaan/tenant termasuk RBAC dan audit log.',
            'is_system' => true,
        ]);

        $rolePlatformAdmin = Role::create([
            'tenant_id' => null,
            'name' => 'platform_superadmin',
            'display_name' => 'Platform Superadmin',
            'description' => 'Administrator platform dengan akses lintas tenant yang diaudit.',
            'is_system' => true,
        ]);

        $hrPerms = [
            'hr.employee.view', 'hr.employee.create', 'hr.employee.update', 'hr.employee.delete',
            'hr.compensation.view', 'hr.organization.view', 'hr.organization.manage',
            'hr.recruitment.view', 'hr.recruitment.manage',
            'hr.attendance.view', 'hr.attendance.manage', 'hr.attendance.correct',
            'hr.schedule.view', 'hr.schedule.manage', 'hr.schedule.publish',
            'hr.leave.view', 'hr.leave.review', 'hr.leave.approve',
            'hr.performance.view', 'hr.performance.manage',
            'hr.training.view', 'hr.training.manage',
            'finance.payroll.prepare',
            'analytics.dashboard.view',
        ];
        $roleHr->permissions()->sync(array_map(fn ($p) => $permIds[$p], $hrPerms));

        $financePerms = [
            'hr.employee.view',
            'hr.organization.view',
            'hr.attendance.view',
            'finance.payroll.view', 'finance.payroll.prepare', 'finance.payroll.calculate',
            'finance.payroll.approve', 'finance.payroll.pay', 'finance.payroll.export',
            'finance.budget.view', 'finance.budget.manage',
            'finance.expense.view', 'finance.expense.create', 'finance.expense.approve',
            'finance.report.view',
            'analytics.dashboard.view',
        ];
        $roleFinance->permissions()->sync(array_map(fn ($p) => $permIds[$p], $financePerms));

        $allPermIds = array_values($permIds);
        $roleTenantAdmin->permissions()->sync($allPermIds);
        $rolePlatformAdmin->permissions()->sync($allPermIds);

        // Tenant 1: PT Nusantara Sentosa Tbk
        $t1 = Tenant::create([
            'code' => 'NUSANTARA',
            'name' => 'PT Nusantara Sentosa Tbk',
            'industry' => 'Manufaktur & Ritel',
            'timezone' => 'Asia/Jakarta',
            'currency' => 'IDR',
            'status' => 'active',
        ]);

        $bJkt = Branch::create(['tenant_id' => $t1->id, 'code' => 'ID-JKT', 'name' => 'Jakarta HQ', 'city' => 'Jakarta', 'region' => 'Jabodetabek', 'kpi_score' => 94.2]);
        $bCkr = Branch::create(['tenant_id' => $t1->id, 'code' => 'ID-CKR', 'name' => 'Pabrik Cikarang', 'city' => 'Bekasi', 'region' => 'Jabodetabek', 'kpi_score' => 79.2]);
        $bSby = Branch::create(['tenant_id' => $t1->id, 'code' => 'ID-SBY', 'name' => 'Surabaya Timur', 'city' => 'Surabaya', 'region' => 'Jawa Timur', 'kpi_score' => 86.5]);
        $bMks = Branch::create(['tenant_id' => $t1->id, 'code' => 'ID-MKS', 'name' => 'Cabang Makassar', 'city' => 'Makassar', 'region' => 'Sulawesi', 'kpi_score' => 81.5]);
        $bBdg = Branch::create(['tenant_id' => $t1->id, 'code' => 'ID-BDG', 'name' => 'Cabang Bandung', 'city' => 'Bandung', 'region' => 'Jawa Barat', 'kpi_score' => 88.9]);

        $dOps = Department::create(['tenant_id' => $t1->id, 'branch_id' => $bCkr->id, 'code' => 'OPS', 'name' => 'Operasional & Pabrik']);
        $dIt = Department::create(['tenant_id' => $t1->id, 'branch_id' => $bJkt->id, 'code' => 'IT', 'name' => 'Teknologi Informasi']);
        $dSales = Department::create(['tenant_id' => $t1->id, 'branch_id' => $bBdg->id, 'code' => 'SLS', 'name' => 'Layanan & Ritel']);
        $dFin = Department::create(['tenant_id' => $t1->id, 'branch_id' => $bJkt->id, 'code' => 'FIN', 'name' => 'Keuangan & Akuntansi']);

        $pSup = Position::create(['tenant_id' => $t1->id, 'department_id' => $dOps->id, 'code' => 'POS-OPS-SUP', 'title' => 'Supervisor Lini Produksi', 'job_family' => 'Operasional', 'job_level' => 'L4', 'headcount_target' => 12, 'base_salary_min' => 9000000, 'base_salary_max' => 13500000]);
        $pEng = Position::create(['tenant_id' => $t1->id, 'department_id' => $dIt->id, 'code' => 'POS-IT-ENG', 'title' => 'Senior Systems Engineer', 'job_family' => 'Teknologi', 'job_level' => 'L5', 'headcount_target' => 8, 'base_salary_min' => 14000000, 'base_salary_max' => 21000000]);
        $pRtl = Position::create(['tenant_id' => $t1->id, 'department_id' => $dSales->id, 'code' => 'POS-RTL-MGR', 'title' => 'Branch Store Manager', 'job_family' => 'Komersial', 'job_level' => 'L4', 'headcount_target' => 10, 'base_salary_min' => 10000000, 'base_salary_max' => 15000000]);

        // Tenant 2: PT Samudra Logistik Mandiri (for cross-tenant isolation tests)
        $t2 = Tenant::create([
            'code' => 'SAMUDRA',
            'name' => 'PT Samudra Logistik Mandiri',
            'industry' => 'Logistik',
            'timezone' => 'Asia/Jakarta',
            'currency' => 'IDR',
            'status' => 'active',
        ]);
        $bT2 = Branch::create(['tenant_id' => $t2->id, 'code' => 'SM-JKT', 'name' => 'Pelabuhan Tanjung Priok', 'city' => 'Jakarta', 'region' => 'Jabodetabek', 'kpi_score' => 90.0]);
        $dT2 = Department::create(['tenant_id' => $t2->id, 'branch_id' => $bT2->id, 'code' => 'LOG', 'name' => 'Distribusi Pelabuhan']);

        // Demo Users
        $pw = Hash::make('password123');
        $uAdmin = User::create(['name' => 'Adi Nugroho (Superadmin)', 'email' => 'superadmin@nusantara.co.id', 'password' => $pw, 'status' => 'active']);
        $uHrJkt = User::create(['name' => 'Sari Kusuma (HR Jakarta/Cikarang)', 'email' => 'hr.jakarta@nusantara.co.id', 'password' => $pw, 'status' => 'active']);
        $uHrBdg = User::create(['name' => 'Dian Pratiwi (HR Bandung)', 'email' => 'hr.bandung@nusantara.co.id', 'password' => $pw, 'status' => 'active']);
        $uFin1 = User::create(['name' => 'Bambang Hartono (Finance Payroll)', 'email' => 'finance@nusantara.co.id', 'password' => $pw, 'status' => 'active']);
        $uFin2 = User::create(['name' => 'Ratna Dewi (Finance Approver)', 'email' => 'finance.approver@nusantara.co.id', 'password' => $pw, 'status' => 'active']);
        $uPlatform = User::create(['name' => 'Platform Admin Workforce 360', 'email' => 'platform@workforce360.id', 'password' => $pw, 'status' => 'active']);
        $uInactive = User::create(['name' => 'Ex Karyawan Nonaktif', 'email' => 'nonaktif@nusantara.co.id', 'password' => $pw, 'status' => 'inactive']);
        $uT2 = User::create(['name' => 'Admin Samudra', 'email' => 'admin@samudra.co.id', 'password' => $pw, 'status' => 'active']);

        $assignAccess = function (User $user, Tenant $tenant, Role $role, array $scopes) {
            DB::table('user_tenant_memberships')->insert([
                'user_id' => $user->id, 'tenant_id' => $tenant->id, 'status' => 'active', 'is_default' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('user_roles')->insert([
                'user_id' => $user->id, 'role_id' => $role->id, 'tenant_id' => $tenant->id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            foreach ($scopes as [$type, $scopeId]) {
                UserDataScope::create(['user_id' => $user->id, 'tenant_id' => $tenant->id, 'scope_type' => $type, 'scope_id' => $scopeId]);
            }
        };

        $assignAccess($uAdmin, $t1, $roleTenantAdmin, [['tenant', null]]);
        $assignAccess($uHrJkt, $t1, $roleHr, [['branch', $bJkt->id], ['branch', $bCkr->id]]);
        $assignAccess($uHrBdg, $t1, $roleHr, [['branch', $bBdg->id]]);
        $assignAccess($uFin1, $t1, $roleFinance, [['tenant', null]]);
        $assignAccess($uFin2, $t1, $roleFinance, [['tenant', null]]);
        $assignAccess($uInactive, $t1, $roleHr, [['tenant', null]]);
        $assignAccess($uPlatform, $t1, $rolePlatformAdmin, [['tenant', null]]);
        $assignAccess($uT2, $t2, $roleTenantAdmin, [['tenant', null]]);

        // Employees Tenant 1
        $empRina = Employee::create([
            'tenant_id' => $t1->id, 'branch_id' => $bJkt->id, 'department_id' => $dIt->id, 'position_id' => $pEng->id,
            'employee_number' => 'EMP-2021-0418', 'full_name' => 'Rina Wijaya', 'email' => 'rina.wijaya@nusantara.co.id',
            'phone' => '0812-8801-4421', 'employment_type' => 'permanent', 'work_pattern' => 'fixed',
            'status' => 'active', 'joined_at' => '2021-08-12', 'base_salary' => 16500000, 'npwp' => '09.254.294.3-407.000',
        ]);
        $empDewi = Employee::create([
            'tenant_id' => $t1->id, 'branch_id' => $bCkr->id, 'department_id' => $dOps->id, 'position_id' => $pSup->id,
            'employee_number' => 'EMP-2022-0812', 'full_name' => 'Dewi Lestari', 'email' => 'dewi.lestari@nusantara.co.id',
            'phone' => '0813-7721-9012', 'employment_type' => 'shift', 'work_pattern' => 'shift',
            'status' => 'active', 'joined_at' => '2022-03-01', 'base_salary' => 10500000, 'npwp' => '08.112.401.2-413.000',
        ]);
        $empHendra = Employee::create([
            'tenant_id' => $t1->id, 'branch_id' => $bSby->id, 'department_id' => $dOps->id, 'position_id' => $pSup->id,
            'employee_number' => 'EMP-2020-0194', 'full_name' => 'Hendra Wijaya', 'email' => 'hendra.wijaya@nusantara.co.id',
            'phone' => '0811-3421-8890', 'employment_type' => 'shift', 'work_pattern' => 'shift',
            'status' => 'active', 'joined_at' => '2020-06-15', 'base_salary' => 11200000, 'npwp' => null,
        ]);
        $empBudi = Employee::create([
            'tenant_id' => $t1->id, 'branch_id' => $bBdg->id, 'department_id' => $dSales->id, 'position_id' => $pRtl->id,
            'employee_number' => 'EMP-2023-1102', 'full_name' => 'Budi Santoso', 'email' => 'budi.santoso@nusantara.co.id',
            'phone' => '0812-2201-5511', 'employment_type' => 'permanent', 'work_pattern' => 'fixed',
            'status' => 'active', 'joined_at' => '2023-01-10', 'base_salary' => 12400000, 'npwp' => '07.991.112.4-422.000',
        ]);
        $empSiti = Employee::create([
            'tenant_id' => $t1->id, 'branch_id' => $bMks->id, 'department_id' => $dSales->id, 'position_id' => $pRtl->id,
            'employee_number' => 'EMP-2024-0309', 'full_name' => 'Siti Aminah', 'email' => 'siti.aminah@nusantara.co.id',
            'phone' => '0852-4190-7712', 'employment_type' => 'contract', 'work_pattern' => 'shift',
            'status' => 'active', 'joined_at' => '2024-02-01', 'base_salary' => 9800000, 'npwp' => null,
        ]);

        // Employee Tenant 2 (isolated!)
        Employee::create([
            'tenant_id' => $t2->id, 'branch_id' => $bT2->id, 'department_id' => $dT2->id,
            'employee_number' => 'SM-2024-001', 'full_name' => 'Fajar Pratama (Samudra)', 'email' => 'fajar@samudra.co.id',
            'employment_type' => 'permanent', 'work_pattern' => 'fixed',
            'status' => 'active', 'joined_at' => '2024-05-01', 'base_salary' => 13000000,
        ]);

        foreach ([$empRina, $empDewi, $empHendra, $empBudi, $empSiti] as $emp) {
            EmployeeAssignment::create([
                'tenant_id' => $t1->id, 'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id, 'department_id' => $emp->department_id,
                'position_id' => $emp->position_id, 'effective_date' => $emp->joined_at,
                'reason' => 'Penempatan awal', 'changed_by_user_id' => $uAdmin->id,
            ]);
        }

        // Attendance & Overtime
        AttendanceEvent::create(['tenant_id' => $t1->id, 'employee_id' => $empRina->id, 'branch_id' => $bJkt->id, 'event_date' => '2026-12-15', 'check_in_time' => '07:55', 'check_out_time' => '17:05', 'status' => 'present', 'late_minutes' => 0, 'overtime_minutes' => 0, 'source' => 'biometric', 'idempotency_key' => 'ATT-RINA-20261215']);
        AttendanceEvent::create(['tenant_id' => $t1->id, 'employee_id' => $empDewi->id, 'branch_id' => $bCkr->id, 'event_date' => '2026-12-15', 'check_in_time' => '06:02', 'check_out_time' => '16:30', 'status' => 'overtime', 'late_minutes' => 0, 'overtime_minutes' => 150, 'source' => 'biometric', 'idempotency_key' => 'ATT-DEWI-20261215']);
        AttendanceEvent::create(['tenant_id' => $t1->id, 'employee_id' => $empHendra->id, 'branch_id' => $bSby->id, 'event_date' => '2026-12-15', 'check_in_time' => '08:22', 'check_out_time' => '18:45', 'status' => 'late', 'late_minutes' => 22, 'overtime_minutes' => 105, 'source' => 'biometric', 'idempotency_key' => 'ATT-HENDRA-20261215']);
        AttendanceEvent::create(['tenant_id' => $t1->id, 'employee_id' => $empBudi->id, 'branch_id' => $bBdg->id, 'event_date' => '2026-12-15', 'check_in_time' => '08:00', 'check_out_time' => '17:00', 'status' => 'present', 'late_minutes' => 0, 'overtime_minutes' => 0, 'source' => 'web', 'idempotency_key' => 'ATT-BUDI-20261215']);

        // Leave Types & Requests
        $ltAnnual = LeaveType::create(['tenant_id' => $t1->id, 'code' => 'ANNUAL', 'name' => 'Cuti Tahunan', 'annual_quota' => 12, 'allow_negative' => false]);
        $ltSick = LeaveType::create(['tenant_id' => $t1->id, 'code' => 'SICK', 'name' => 'Izin Sakit', 'annual_quota' => 14, 'allow_negative' => true]);
        LeaveBalance::create(['tenant_id' => $t1->id, 'employee_id' => $empDewi->id, 'leave_type_id' => $ltAnnual->id, 'year' => 2026, 'entitled_days' => 12, 'used_days' => 2]);
        LeaveBalance::create(['tenant_id' => $t1->id, 'employee_id' => $empBudi->id, 'leave_type_id' => $ltAnnual->id, 'year' => 2026, 'entitled_days' => 12, 'used_days' => 1]);
        LeaveRequest::create([
            'tenant_id' => $t1->id, 'employee_id' => $empDewi->id, 'branch_id' => $bCkr->id, 'department_id' => $dOps->id,
            'leave_type_id' => $ltAnnual->id, 'start_date' => '2026-12-22', 'end_date' => '2026-12-24',
            'days_count' => 3, 'reason' => 'Keperluan keluarga akhir tahun', 'status' => 'submitted',
        ]);
        LeaveRequest::create([
            'tenant_id' => $t1->id, 'employee_id' => $empBudi->id, 'branch_id' => $bBdg->id, 'department_id' => $dSales->id,
            'leave_type_id' => $ltSick->id, 'start_date' => '2026-12-18', 'end_date' => '2026-12-18',
            'days_count' => 1, 'reason' => 'Pemeriksaan medis rutin', 'status' => 'submitted',
        ]);

        // Shifts, Requisitions, Trainings
        ShiftAssignment::create(['tenant_id' => $t1->id, 'employee_id' => $empDewi->id, 'branch_id' => $bCkr->id, 'shift_date' => '2026-12-16', 'shift_code' => 'Pagi', 'start_time' => '06:00', 'end_time' => '14:00', 'status' => 'published']);
        ShiftAssignment::create(['tenant_id' => $t1->id, 'employee_id' => $empHendra->id, 'branch_id' => $bSby->id, 'shift_date' => '2026-12-16', 'shift_code' => 'Siang', 'start_time' => '14:00', 'end_time' => '22:00', 'status' => 'published']);
        Requisition::create(['tenant_id' => $t1->id, 'branch_id' => $bCkr->id, 'department_id' => $dOps->id, 'position_title' => 'Operator Lini Perakitan', 'headcount_needed' => 10, 'candidates_count' => 42, 'stage' => 'interview', 'status' => 'active']);
        Requisition::create(['tenant_id' => $t1->id, 'branch_id' => $bJkt->id, 'department_id' => $dIt->id, 'position_title' => 'Backend Laravel Engineer', 'headcount_needed' => 2, 'candidates_count' => 19, 'stage' => 'offer', 'status' => 'active']);
        TrainingCourse::create(['tenant_id' => $t1->id, 'title' => 'Keselamatan Kerja Industri (K3)', 'category' => 'Kepatuhan', 'mandatory' => true, 'enrolled_count' => 385, 'completion_rate' => 94.8, 'status' => 'active']);
        TrainingCourse::create(['tenant_id' => $t1->id, 'title' => 'Kepemimpinan Supervisor Lini', 'category' => 'Manajerial', 'mandatory' => false, 'enrolled_count' => 48, 'completion_rate' => 81.2, 'status' => 'active']);

        // Payroll Period & Sample Calculated Run (by Finance 1, ready for Finance 2 to approve -> pay)
        $periodNov = PayrollPeriod::create(['tenant_id' => $t1->id, 'code' => '2026-11', 'name' => 'November 2026', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30', 'pay_date' => '2026-11-25', 'status' => 'closed']);
        $periodDec = PayrollPeriod::create(['tenant_id' => $t1->id, 'code' => '2026-12', 'name' => 'Desember 2026', 'start_date' => '2026-12-01', 'end_date' => '2026-12-31', 'pay_date' => '2026-12-25', 'status' => 'open']);

        $paidRun = PayrollRun::create([
            'tenant_id' => $t1->id, 'payroll_period_id' => $periodNov->id, 'run_number' => 'PR-202611-001',
            'status' => 'paid', 'employee_count' => 2, 'total_gross' => 31075000, 'total_deductions' => 2363750, 'total_net' => 28711250,
            'prepared_by_user_id' => $uHrJkt->id, 'calculated_by_user_id' => $uFin1->id, 'approved_by_user_id' => $uFin2->id, 'paid_by_user_id' => $uFin2->id,
            'calculated_at' => now()->subDays(22), 'approved_at' => now()->subDays(21), 'paid_at' => now()->subDays(20),
            'payment_idempotency_key' => 'SEED-NOV-2026', 'payment_reference' => 'PAY-20261125-001',
        ]);
        $itemNov = PayrollItem::create([
            'tenant_id' => $t1->id, 'payroll_run_id' => $paidRun->id, 'employee_id' => $empRina->id,
            'base_salary' => 16500000, 'allowances' => 2475000, 'overtime_pay' => 0,
            'gross_pay' => 18975000, 'tax_pph21' => 948750, 'bpjs_deduction' => 495000, 'net_pay' => 17531250,
        ]);
        Payslip::create([
            'tenant_id' => $t1->id, 'payroll_run_id' => $paidRun->id, 'payroll_item_id' => $itemNov->id,
            'employee_id' => $empRina->id, 'slip_number' => 'SLP-202611-0418', 'period_label' => 'November 2026',
            'net_pay' => 17531250, 'distribution_status' => 'sent', 'released_at' => now()->subDays(20),
        ]);

        // December Run in 'calculated' state (by uFin1) -> tests Separation of Duties!
        $decRun = PayrollRun::create([
            'tenant_id' => $t1->id, 'payroll_period_id' => $periodDec->id, 'run_number' => 'PR-202612-001',
            'status' => 'calculated', 'employee_count' => 5, 'total_gross' => 71790000, 'total_deductions' => 5401500, 'total_net' => 66388500,
            'prepared_by_user_id' => $uHrJkt->id, 'calculated_by_user_id' => $uFin1->id, 'calculated_at' => now(),
        ]);
        foreach ([$empRina, $empDewi, $empHendra, $empBudi, $empSiti] as $emp) {
            $base = (float) $emp->base_salary;
            $allow = round($base * 0.15, 2);
            $ot = $emp->work_pattern === 'shift' ? round($base * 0.08, 2) : 0;
            $gross = $base + $allow + $ot;
            $tax = round($gross * 0.05, 2);
            $bpjs = round($base * 0.03, 2);
            PayrollItem::create([
                'tenant_id' => $t1->id, 'payroll_run_id' => $decRun->id, 'employee_id' => $emp->id,
                'base_salary' => $base, 'allowances' => $allow, 'overtime_pay' => $ot,
                'gross_pay' => $gross, 'tax_pph21' => $tax, 'bpjs_deduction' => $bpjs,
                'net_pay' => $gross - $tax - $bpjs,
                'anomalies' => empty($emp->npwp) ? ['Belum memiliki NPWP'] : null,
            ]);
        }

        // Budgets, Expenses, Integrations, Import Batch
        Budget::create(['tenant_id' => $t1->id, 'branch_id' => $bCkr->id, 'fiscal_year' => 2026, 'name' => 'Anggaran SDM & Lembur Cikarang', 'allocated_amount' => 450000000, 'committed_amount' => 310000000, 'actual_spent' => 285000000]);
        Budget::create(['tenant_id' => $t1->id, 'branch_id' => $bJkt->id, 'fiscal_year' => 2026, 'name' => 'Anggaran Operasional HQ', 'allocated_amount' => 620000000, 'committed_amount' => 410000000, 'actual_spent' => 390000000]);
        Expense::create(['tenant_id' => $t1->id, 'branch_id' => $bCkr->id, 'submitted_by_user_id' => $uFin1->id, 'category' => 'Pelatihan K3', 'title' => 'Sertifikasi Keselamatan Operator Shift', 'amount' => 18500000, 'expense_date' => '2026-12-10', 'reference_no' => 'EXP-2026-019', 'status' => 'submitted']);

        IntegrationConnection::create(['tenant_id' => $t1->id, 'provider' => 'SAP S/4HANA HCM', 'category' => 'ERP / HRIS', 'status' => 'connected', 'last_sync_at' => now()->subMinutes(12), 'records_synced' => 12480, 'sync_frequency' => '15 menit']);
        IntegrationConnection::create(['tenant_id' => $t1->id, 'provider' => 'Terminal Biometrik ZKTeco', 'category' => 'Presensi', 'status' => 'connected', 'last_sync_at' => now()->subMinutes(5), 'records_synced' => 4820, 'sync_frequency' => 'Real-time']);
        IntegrationConnection::create(['tenant_id' => $t1->id, 'provider' => 'Sistem POS & Produksi Pabrik', 'category' => 'Operasional', 'status' => 'warning', 'last_sync_at' => now()->subHours(3), 'records_synced' => 912, 'sync_frequency' => '1 jam']);

        ImportBatch::create([
            'tenant_id' => $t1->id, 'uploaded_by_user_id' => $uAdmin->id,
            'source_name' => 'master_karyawan_des_2026.csv', 'target_entity' => 'employees',
            'total_rows' => 2, 'valid_rows' => 2, 'error_rows' => 0, 'status' => 'validated',
            'preview_rows' => [
                ['employee_number' => 'EMP-2026-9001', 'full_name' => 'Andi Setiawan', 'email' => 'andi.s@nusantara.co.id', 'branch_code' => 'ID-JKT', 'department_code' => 'IT', 'validation_status' => 'valid', 'error_reason' => null],
                ['employee_number' => 'EMP-2026-9002', 'full_name' => 'Laras Putri', 'email' => 'laras.p@nusantara.co.id', 'branch_code' => 'ID-CKR', 'department_code' => 'OPS', 'validation_status' => 'valid', 'error_reason' => null],
            ],
        ]);

        Reimbursement::create([
            'tenant_id' => $t1->id, 'employee_id' => $empRina->id, 'branch_id' => $bJkt->id,
            'category' => 'Perjalanan Dinas', 'title' => 'Transportasi Audit Cabang Cikarang',
            'amount' => 450000, 'claim_date' => '2026-12-12', 'receipt_reference' => 'RMB-2026-011', 'status' => 'submitted',
        ]);

        $models = [
            ['workforce_demand', 'TFT-Demand-Baseline', '3.1.0', 'Peramalan Kebutuhan SDM', 'Ridge Time-Series + Seasonal Baseline', 'MAPE', '3.4%', 0.080],
            ['payroll_cost', 'SARIMAX-Payroll-Baseline', '2.8.0', 'Peramalan Biaya Penggajian', 'Ridge Cost Regression + Overtime Factor', 'MAPE', '2.1%', 0.060],
            ['anomaly_detection', 'IsolationForest-Ops', '2.5.0', 'Deteksi Anomali Operasional', 'IsolationForest + Robust Z-Score', 'Precision', '93.2%', 0.110],
            ['turnover_risk', 'Turnover-Gradient-Scorer', '4.2.0', 'Analisis Risiko Turnover', 'Calibrated Logistic Risk Scorer', 'ROC-AUC', '0.91', 0.090],
            ['productivity_forecast', 'Prod-Index-Regressor', '3.4.0', 'Peramalan Produktivitas', 'Ridge Productivity Index', 'R2', '0.88', 0.070],
            ['branch_performance', 'BranchEnsemble-KPI', '3.0.0', 'Prediksi Kinerja Cabang', 'Weighted KPI Momentum + Overtime Penalty', 'R2', '0.89', 0.050],
            ['workforce_segmentation', 'KMeans-Workforce-Seg', '1.9.0', 'Segmentasi Tenaga Kerja', 'StandardScaler + K-Means Clustering', 'Silhouette', '0.74', 0.040],
        ];
        foreach ($models as [$key, $name, $ver, $uc, $algo, $mlbl, $mval, $psi]) {
            ModelRegistry::create([
                'tenant_id' => $t1->id, 'model_key' => $key, 'model_name' => $name, 'model_version' => $ver,
                'use_case' => $uc, 'algorithm' => $algo, 'stage' => 'production',
                'primary_metric_label' => $mlbl, 'primary_metric_value' => $mval, 'drift_psi' => $psi,
                'approval_status' => 'approved', 'last_trained_at' => now()->subDays(4),
            ]);
        }
    }
}
