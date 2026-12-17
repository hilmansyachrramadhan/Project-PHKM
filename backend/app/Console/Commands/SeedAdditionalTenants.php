<?php

namespace App\Console\Commands;

use App\Models\Branch;
use App\Models\Department;
use App\Models\LeaveType;
use App\Models\PayrollPeriod;
use App\Models\PayrollRun;
use App\Models\Position;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\MasterDataBootstrapService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class SeedAdditionalTenants extends Command
{
    protected $signature = 'workforce:seed-tenants {--count=15 : Number of additional PTs to create} {--enrich-samudra : Also populate PT Samudra Logistik Mandiri to 10 branches and full datasets}';
    protected $description = 'Seed additional multi-industry Indonesian PTs with 10-14 branches and full relational datasets';

    private const PT_SPECS = [
        ['code' => 'GARUDA', 'name' => 'PT Garuda Niaga Nusantara', 'industry' => 'Retail Modern', 'branches' => 12, 'emp_base' => 15, 'salary_base' => 7_200_000],
        ['code' => 'KARTIKA', 'name' => 'PT Kartika Manufaktur Jaya', 'industry' => 'Manufaktur', 'branches' => 10, 'emp_base' => 18, 'salary_base' => 7_800_000],
        ['code' => 'MANDALA', 'name' => 'PT Mandala Logistik Ekspres', 'industry' => 'Logistik & Kargo', 'branches' => 14, 'emp_base' => 13, 'salary_base' => 7_400_000],
        ['code' => 'MERDEKA', 'name' => 'PT Merdeka Medika Sentosa', 'industry' => 'Kesehatan & Klinik', 'branches' => 11, 'emp_base' => 14, 'salary_base' => 8_600_000],
        ['code' => 'SENTOSA', 'name' => 'PT Sentosa Hospitality Grup', 'industry' => 'Perhotelan', 'branches' => 10, 'emp_base' => 16, 'salary_base' => 7_000_000],
        ['code' => 'CAHAYA', 'name' => 'PT Cahaya Kuliner Indonesia', 'industry' => 'Food & Beverage', 'branches' => 13, 'emp_base' => 14, 'salary_base' => 6_500_000],
        ['code' => 'MAKMUR', 'name' => 'PT Makmur Konstruksi Abadi', 'industry' => 'Konstruksi', 'branches' => 10, 'emp_base' => 15, 'salary_base' => 8_400_000],
        ['code' => 'PRIMA', 'name' => 'PT Prima Teknologi Digital', 'industry' => 'Teknologi Informasi', 'branches' => 10, 'emp_base' => 14, 'salary_base' => 11_500_000],
        ['code' => 'SINAR', 'name' => 'PT Sinar Finansial Mandiri', 'industry' => 'Fintech & Pembiayaan', 'branches' => 12, 'emp_base' => 13, 'salary_base' => 10_200_000],
        ['code' => 'ANDALAN', 'name' => 'PT Andalan Agro Perkasa', 'industry' => 'Agribisnis', 'branches' => 11, 'emp_base' => 15, 'salary_base' => 6_800_000],
        ['code' => 'BINTANG', 'name' => 'PT Bintang Otomotif Sejahtera', 'industry' => 'Otomotif', 'branches' => 12, 'emp_base' => 14, 'salary_base' => 8_100_000],
        ['code' => 'JAYA', 'name' => 'PT Jaya Farmasi Utama', 'industry' => 'Farmasi', 'branches' => 11, 'emp_base' => 13, 'salary_base' => 8_900_000],
        ['code' => 'MEGA', 'name' => 'PT Mega Energi Terbarukan', 'industry' => 'Energi & Utilitas', 'branches' => 10, 'emp_base' => 14, 'salary_base' => 9_800_000],
        ['code' => 'SURYA', 'name' => 'PT Surya Edukasi Cendekia', 'industry' => 'Pendidikan & Pelatihan', 'branches' => 10, 'emp_base' => 12, 'salary_base' => 7_900_000],
        ['code' => 'CEMERLANG', 'name' => 'PT Cemerlang Telekomunikasi Prima', 'industry' => 'Telekomunikasi', 'branches' => 13, 'emp_base' => 14, 'salary_base' => 9_400_000],
    ];

    private const CITY_POOL = [
        ['Jakarta Pusat', 'DKI Jakarta'],
        ['Jakarta Selatan', 'DKI Jakarta'],
        ['Jakarta Barat', 'DKI Jakarta'],
        ['Bandung', 'Jawa Barat'],
        ['Bekasi', 'Jawa Barat'],
        ['Tangerang', 'Banten'],
        ['Surabaya', 'Jawa Timur'],
        ['Malang', 'Jawa Timur'],
        ['Semarang', 'Jawa Tengah'],
        ['Yogyakarta', 'DI Yogyakarta'],
        ['Medan', 'Sumatera Utara'],
        ['Makassar', 'Sulawesi Selatan'],
        ['Denpasar', 'Bali'],
        ['Balikpapan', 'Kalimantan Timur'],
        ['Batam', 'Kepulauan Riau'],
    ];

    private const FIRST_NAMES = ['Adi', 'Budi', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hendra', 'Indah', 'Joko', 'Kartika', 'Lukman', 'Maya', 'Nadia', 'Omar', 'Putri', 'Rama', 'Sari', 'Taufik', 'Vina', 'Wahyu', 'Yusuf', 'Zahra'];
    private const LAST_NAMES = ['Pratama', 'Wijaya', 'Santoso', 'Lestari', 'Kusuma', 'Hartono', 'Setiawan', 'Hidayat', 'Nugroho', 'Saputra', 'Permata', 'Anggraini', 'Siregar', 'Nasution', 'Mahendra', 'Wulandari'];

    public function __construct(private MasterDataBootstrapService $bootstrap)
    {
        parent::__construct();
    }

    public function handle(): int
    {
        $limit = max(1, min((int) $this->option('count'), count(self::PT_SPECS)));
        $specs = array_slice(self::PT_SPECS, 0, $limit);
        $superRoleId = Role::where('name', 'tenant_superadmin')->value('id');
        $platformUser = User::where('email', 'platform@workforce360.id')->first();
        $passwordHash = Hash::make('password123');
        $created = 0;

        foreach ($specs as $idx => $spec) {
            if (Tenant::where('code', $spec['code'])->exists()) {
                $this->line("Skip {$spec['code']} (sudah ada).");
                continue;
            }

            mt_srand(9000 + $idx * 137);
            DB::transaction(function () use ($spec, $idx, $superRoleId, $platformUser, $passwordHash) {
                $this->seedTenantBundle($spec, $idx, $superRoleId, $platformUser, $passwordHash);
            });
            $created++;
            $this->info("Seeded {$spec['name']} ({$spec['branches']} cabang)");
        }

        $this->info("Selesai: {$created} PT baru ditambahkan. Total PT sekarang: " . Tenant::count());

        if ($this->option('enrich-samudra')) {
            $samudra = Tenant::where('code', 'SAMUDRA')->first();
            if ($samudra && Branch::where('tenant_id', $samudra->id)->count() < 5) {
                $samAdmin = User::where('email', 'admin@samudra.co.id')->first() ?? $platformUser;
                mt_srand(7777);
                DB::transaction(function () use ($samudra, $samAdmin) {
                    $this->bootstrap->ensureDefaultsForTenant($samudra->id);
                    $this->populateTenantData($samudra, [
                        'code' => 'SM',
                        'name' => $samudra->name,
                        'industry' => $samudra->industry ?: 'Logistik',
                        'branches' => 10,
                        'emp_base' => 15,
                        'salary_base' => 7_800_000,
                    ], 16, $samAdmin);
                });
                $this->info('Enriched PT Samudra Logistik Mandiri ke 10 cabang + transaksi lengkap.');
            }
        }

        return self::SUCCESS;
    }

    private function seedTenantBundle(array $spec, int $idx, ?int $superRoleId, ?User $platformUser, string $passwordHash): void
    {
        $now = now()->toDateTimeString();
        $code = $spec['code'];

        $tenant = Tenant::create([
            'code' => $code,
            'name' => $spec['name'],
            'industry' => $spec['industry'],
            'timezone' => 'Asia/Jakarta',
            'currency' => 'IDR',
            'status' => 'active',
        ]);
        $tid = $tenant->id;

        $this->bootstrap->ensureDefaultsForTenant($tid);

        // Tenant admin user + platform_superadmin scope
        $slug = strtolower($code);
        $adminUser = User::create([
            'name' => "Superadmin {$code}",
            'email' => "superadmin@{$slug}.co.id",
            'password' => $passwordHash,
            'status' => 'active',
        ]);
        DB::table('user_tenant_memberships')->insert([
            'user_id' => $adminUser->id, 'tenant_id' => $tid, 'status' => 'active', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now,
        ]);
        if ($superRoleId) {
            DB::table('user_roles')->insert([
                'user_id' => $adminUser->id, 'role_id' => $superRoleId, 'tenant_id' => $tid, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
        DB::table('user_data_scopes')->insert([
            'user_id' => $adminUser->id, 'tenant_id' => $tid, 'scope_type' => 'tenant', 'scope_id' => null, 'created_at' => $now, 'updated_at' => $now,
        ]);

        if ($platformUser) {
            DB::table('user_tenant_memberships')->insertOrIgnore([
                'user_id' => $platformUser->id, 'tenant_id' => $tid, 'status' => 'active', 'is_default' => false, 'created_at' => $now, 'updated_at' => $now,
            ]);
            DB::table('user_data_scopes')->insertOrIgnore([
                'user_id' => $platformUser->id, 'tenant_id' => $tid, 'scope_type' => 'tenant', 'scope_id' => null, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }

        $this->populateTenantData($tenant, $spec, $idx, $adminUser);
    }

    private function populateTenantData(Tenant $tenant, array $spec, int $idx, User $adminUser): void
    {
        $now = now()->toDateTimeString();
        $tid = $tenant->id;
        $code = $spec['code'];
        $slug = strtolower($code);

        // Branches (preserve existing if enriching, reach target count)
        $branches = Branch::where('tenant_id', $tid)->get()->all();
        $startBranch = count($branches);
        for ($b = $startBranch; $b < $spec['branches']; $b++) {
            $cityPair = self::CITY_POOL[($idx * 3 + $b) % count(self::CITY_POOL)];
            $bNum = str_pad((string) ($b + 1), 2, '0', STR_PAD_LEFT);
            $kpi = round(mt_rand(7650, 9680) / 100, 2);
            $branches[] = Branch::create([
                'tenant_id' => $tid,
                'code' => "{$code}-BR{$bNum}",
                'name' => "{$cityPair[0]} Unit {$bNum}",
                'city' => $cityPair[0],
                'region' => $cityPair[1],
                'kpi_score' => $kpi,
                'status' => 'active',
            ]);
        }

        // Departments spread evenly across branches
        $deptNames = [
            'Operasional Utama', 'Layanan Pelanggan', 'Keuangan & Akuntansi', 'Sumber Daya Manusia',
            'Logistik & Distribusi', 'Penjualan & Pemasaran', 'Teknologi Informasi', 'Kepatuhan & K3',
            'Pengadaan & Vendor',
        ];
        $depts = Department::where('tenant_id', $tid)->get()->all();
        for ($dIdx = count($depts); $dIdx < count($deptNames); $dIdx++) {
            $dNum = str_pad((string) ($dIdx + 1), 2, '0', STR_PAD_LEFT);
            $depts[] = Department::create([
                'tenant_id' => $tid,
                'branch_id' => $branches[$dIdx % count($branches)]->id,
                'code' => "DEPT-{$dNum}",
                'name' => $deptNames[$dIdx],
                'status' => 'active',
            ]);
        }

        // Positions
        $posTemplates = [
            ['Operasional', 'L2', 'Staf Operasional'],
            ['Operasional', 'L3', 'Koordinator Unit'],
            ['Operasional', 'L4', 'Supervisor Cabang'],
            ['Operasional', 'L5', 'Kepala Cabang'],
            ['Layanan', 'L2', 'Staf Layanan Pelanggan'],
            ['Layanan', 'L3', 'Team Lead Layanan'],
            ['Keuangan', 'L3', 'Analis Keuangan'],
            ['Keuangan', 'L4', 'Supervisor Payroll'],
            ['SDM', 'L3', 'HR Generalist'],
            ['Logistik', 'L2', 'Operator Logistik'],
            ['Teknologi', 'L3', 'System Support'],
            ['Penjualan', 'L3', 'Account Executive'],
        ];
        $positions = [];
        foreach ($posTemplates as $pIdx => $pt) {
            $pNum = str_pad((string) ($pIdx + 1), 2, '0', STR_PAD_LEFT);
            $baseMin = (int) ($spec['salary_base'] * (0.85 + ($pIdx % 4) * 0.25));
            $positions[] = Position::create([
                'tenant_id' => $tid,
                'department_id' => $depts[$pIdx % count($depts)]->id,
                'code' => "POS-{$pNum}",
                'title' => $pt[2],
                'job_family' => $pt[0],
                'job_level' => $pt[1],
                'headcount_target' => mt_rand(5, 25),
                'base_salary_min' => $baseMin,
                'base_salary_max' => (int) ($baseMin * 1.45),
                'status' => 'active',
            ]);
        }

        // Leave Types
        $leaveSeed = [
            ['CT-TAHUNAN', 'Cuti Tahunan', 12, 0],
            ['CT-SAKIT', 'Cuti Sakit', 14, 1],
            ['CT-MELAHIRKAN', 'Cuti Melahirkan', 90, 0],
            ['CT-MENIKAH', 'Cuti Menikah', 3, 0],
            ['CT-DUKA', 'Cuti Duka', 3, 0],
            ['CT-IZIN', 'Izin Khusus', 5, 0],
            ['CT-BESAR', 'Cuti Besar', 15, 0],
        ];
        $leaveTypes = [];
        foreach ($leaveSeed as $lt) {
            $leaveTypes[] = LeaveType::create([
                'tenant_id' => $tid,
                'code' => $lt[0],
                'name' => $lt[1],
                'annual_quota' => $lt[2],
                'allow_negative' => $lt[3],
            ]);
        }

        // Employees + Assignments
        $empRows = [];
        $joinMonths = ['2024-03-10', '2025-02-15', '2025-09-01', '2026-04-05', '2026-06-20', '2026-07-12', '2026-08-18', '2026-09-14', '2026-10-10', '2026-11-08', '2026-12-03'];
        $seq = 1;
        foreach ($branches as $bIdx => $br) {
            $empInBranch = $spec['emp_base'] + mt_rand(-3, 5);
            for ($e = 0; $e < $empInBranch; $e++) {
                $fn = self::FIRST_NAMES[($seq + $idx) % count(self::FIRST_NAMES)];
                $ln = self::LAST_NAMES[($seq * 3 + $bIdx) % count(self::LAST_NAMES)];
                $empType = ($seq % 10 < 5) ? 'permanent' : (($seq % 10 < 8) ? 'contract' : 'shift');
                $workPat = ($empType === 'shift' || $seq % 2 === 0) ? 'shift' : 'fixed';
                $rStat = mt_rand(1, 100);
                $status = $rStat <= 82 ? 'active' : ($rStat <= 92 ? 'probation' : ($rStat <= 97 ? 'resigned' : 'terminated'));
                $pos = $positions[$seq % count($positions)];
                $dept = $depts[$seq % count($depts)];
                $sal = (int) $pos->base_salary_min + mt_rand(0, 15) * 150_000;
                $empNo = $code . '-' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
                $empRows[] = [
                    'tenant_id' => $tid,
                    'branch_id' => $br->id,
                    'department_id' => $dept->id,
                    'position_id' => $pos->id,
                    'employee_number' => $empNo,
                    'full_name' => "{$fn} {$ln}",
                    'email' => strtolower($empNo) . "@{$slug}.co.id",
                    'phone' => '0812' . str_pad((string) mt_rand(10000000, 99999999), 8, '0', STR_PAD_LEFT),
                    'employment_type' => $empType,
                    'work_pattern' => $workPat,
                    'status' => $status,
                    'joined_at' => $joinMonths[$seq % count($joinMonths)],
                    'base_salary' => $sal,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $seq++;
            }
        }
        $this->insertChunked('employees', $empRows);
        $empList = DB::table('employees')->where('tenant_id', $tid)->get(['id', 'branch_id', 'department_id', 'position_id', 'joined_at', 'base_salary', 'work_pattern', 'status']);

        $assignRows = [];
        $leaveBalRows = [];
        foreach ($empList as $emp) {
            $assignRows[] = [
                'tenant_id' => $tid,
                'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id,
                'department_id' => $emp->department_id,
                'position_id' => $emp->position_id,
                'effective_date' => $emp->joined_at,
                'reason' => 'Penempatan awal PT',
                'changed_by_user_id' => $adminUser->id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $leaveBalRows[] = [
                'tenant_id' => $tid,
                'employee_id' => $emp->id,
                'leave_type_id' => $leaveTypes[0]->id,
                'year' => 2026,
                'entitled_days' => 12,
                'used_days' => mt_rand(0, 6),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('employee_assignments', $assignRows);
        $this->insertChunked('leave_balances', $leaveBalRows);

        // Leave Requests (25 per PT)
        $leaveReqRows = [];
        $leaveStatuses = ['submitted', 'approved', 'approved', 'approved', 'rejected', 'cancelled'];
        for ($lr = 0; $lr < 25; $lr++) {
            $emp = $empList[$lr % $empList->count()];
            $st = $leaveStatuses[$lr % count($leaveStatuses)];
            $day = str_pad((string) (10 + ($lr % 18)), 2, '0', STR_PAD_LEFT);
            $leaveReqRows[] = [
                'tenant_id' => $tid,
                'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id,
                'department_id' => $emp->department_id,
                'leave_type_id' => $leaveTypes[$lr % 3]->id,
                'start_date' => "2026-12-{$day}",
                'end_date' => "2026-12-{$day}",
                'days_count' => 1,
                'reason' => 'Keperluan pribadi / keluarga',
                'status' => $st,
                'reviewed_by_user_id' => $st === 'submitted' ? null : $adminUser->id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('leave_requests', $leaveReqRows);

        // Shift Assignments (14 days: 2026-12-14 .. 2026-12-27) + Attendance Events (12 days Dec) + Overtime
        $shiftPool = [
            ['SHF-DAY', '09:00', '17:00'],
            ['SHF-MORN', '07:00', '15:00'],
            ['SHF-AFT', '14:00', '22:00'],
            ['SHF-FLEX', '08:00', '16:00'],
        ];
        $shiftRows = [];
        $attRows = [];
        $otRows = [];
        $activeEmps = $empList->whereIn('status', ['active', 'probation'])->values();

        foreach ($activeEmps as $eIdx => $emp) {
            for ($d = 14; $d <= 27; $d++) {
                $dateIso = sprintf('2026-12-%02d', $d);
                $dow = (int) date('N', strtotime($dateIso));
                $isWeekend = $dow >= 6;
                if ($emp->work_pattern === 'fixed' && $isWeekend) {
                    continue;
                }
                if ($emp->work_pattern === 'shift' && (($eIdx + $d) % 7 === 0)) {
                    $sh = ['LIBUR', '00:00', '00:00'];
                } else {
                    $sh = $shiftPool[($eIdx + $d) % count($shiftPool)];
                }
                $shiftRows[] = [
                    'tenant_id' => $tid,
                    'employee_id' => $emp->id,
                    'branch_id' => $emp->branch_id,
                    'shift_date' => $dateIso,
                    'shift_code' => $sh[0],
                    'start_time' => $sh[1],
                    'end_time' => $sh[2],
                    'status' => ($d >= 24 && $eIdx % 5 === 0) ? 'draft' : 'published',
                    'version' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            // Attendance events for 2026-12-01..2026-12-15
            for ($d = 1; $d <= 15; $d++) {
                $dateIso = sprintf('2026-12-%02d', $d);
                if ((int) date('N', strtotime($dateIso)) >= 6 && $emp->work_pattern === 'fixed') {
                    continue;
                }
                $roll = mt_rand(1, 100);
                $st = $roll <= 78 ? 'present' : ($roll <= 90 ? 'late' : ($roll <= 95 ? 'overtime' : ($roll <= 97 ? 'leave' : 'absent')));
                $lateMins = $st === 'late' ? mt_rand(10, 45) : 0;
                $otMins = $st === 'overtime' ? mt_rand(60, 180) : 0;
                $attRows[] = [
                    'tenant_id' => $tid,
                    'employee_id' => $emp->id,
                    'branch_id' => $emp->branch_id,
                    'event_date' => $dateIso,
                    'check_in_time' => $st === 'absent' ? null : ($st === 'late' ? '08:32' : '08:00'),
                    'check_out_time' => $st === 'absent' ? null : ($st === 'overtime' ? '19:30' : '17:00'),
                    'status' => $st,
                    'late_minutes' => $lateMins,
                    'overtime_minutes' => $otMins,
                    'source' => 'biometric',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }
        $this->insertChunked('shift_assignments', $shiftRows);
        $this->insertChunked('attendance_events', $attRows);

        for ($o = 0; $o < 45; $o++) {
            $emp = $activeEmps[$o % $activeEmps->count()];
            $hrs = mt_rand(2, 5);
            $cost = $hrs * 75_000;
            $otRows[] = [
                'tenant_id' => $tid,
                'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id,
                'overtime_code' => "{$code}-OT-" . str_pad((string) ($o + 1), 4, '0', STR_PAD_LEFT),
                'overtime_date' => sprintf('2026-12-%02d', 1 + ($o % 15)),
                'start_time' => '17:00',
                'end_time' => sprintf('%02d:00', 17 + $hrs),
                'total_hours' => $hrs,
                'overtime_type' => 'weekday',
                'approval_status' => $o % 6 === 0 ? 'pending' : 'approved',
                'estimated_cost' => $cost,
                'actual_cost' => $cost,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('overtime_records', $otRows);

        // Payroll Periods & Runs (6 months: Jul - Des 2026)
        $monthsMeta = [
            ['2026-07', 'Juli 2026', 'closed', 'paid'],
            ['2026-08', 'Agustus 2026', 'closed', 'paid'],
            ['2026-09', 'September 2026', 'closed', 'paid'],
            ['2026-10', 'Oktober 2026', 'closed', 'paid'],
            ['2026-11', 'November 2026', 'closed', 'paid'],
            ['2026-12', 'Desember 2026', 'open', 'calculated'],
        ];
        $sumBase = $activeEmps->sum('base_salary');
        foreach ($monthsMeta as $mIdx => $mm) {
            $period = PayrollPeriod::create([
                'tenant_id' => $tid,
                'code' => $mm[0],
                'name' => $mm[1],
                'start_date' => "{$mm[0]}-01",
                'end_date' => date('Y-m-t', strtotime("{$mm[0]}-01")),
                'pay_date' => "{$mm[0]}-25",
                'status' => $mm[2],
            ]);
            $factor = 0.92 + 0.016 * $mIdx;
            $gross = round($sumBase * 1.19 * $factor, 2);
            $ded = round($gross * 0.075, 2);
            $net = round($gross - $ded, 2);
            $run = PayrollRun::create([
                'tenant_id' => $tid,
                'payroll_period_id' => $period->id,
                'run_number' => "{$code}-PR-" . str_replace('-', '', $mm[0]),
                'status' => $mm[3],
                'employee_count' => $activeEmps->count(),
                'total_gross' => $gross,
                'total_deductions' => $ded,
                'total_net' => $net,
                'prepared_by_user_id' => $adminUser->id,
                'calculated_by_user_id' => $adminUser->id,
                'approved_by_user_id' => $mm[3] === 'paid' ? $adminUser->id : null,
                'paid_by_user_id' => $mm[3] === 'paid' ? $adminUser->id : null,
                'payment_idempotency_key' => $mm[3] === 'paid' ? "{$code}-PAY-{$mm[0]}" : null,
            ]);

            if ($mIdx >= 4) {
                $itemRows = [];
                foreach ($activeEmps as $emp) {
                    $base = (float) $emp->base_salary;
                    $allow = round($base * 0.15, 2);
                    $ot = round($base * 0.04, 2);
                    $g = $base + $allow + $ot;
                    $tax = round($g * 0.045, 2);
                    $bpjs = round($base * 0.03, 2);
                    $itemRows[] = [
                        'tenant_id' => $tid,
                        'payroll_run_id' => $run->id,
                        'employee_id' => $emp->id,
                        'base_salary' => $base,
                        'allowances' => $allow,
                        'overtime_pay' => $ot,
                        'gross_pay' => $g,
                        'tax_pph21' => $tax,
                        'bpjs_deduction' => $bpjs,
                        'net_pay' => $g - $tax - $bpjs,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
                $this->insertChunked('payroll_items', $itemRows);

                if ($mm[3] === 'paid') {
                    $savedItems = DB::table('payroll_items')->where('payroll_run_id', $run->id)->limit(30)->get();
                    $slipRows = [];
                    foreach ($savedItems as $sIdx => $it) {
                        $slipRows[] = [
                            'tenant_id' => $tid,
                            'payroll_run_id' => $run->id,
                            'payroll_item_id' => $it->id,
                            'employee_id' => $it->employee_id,
                            'slip_number' => "{$code}-SLP-202611-" . str_pad((string) ($sIdx + 1), 4, '0', STR_PAD_LEFT),
                            'period_label' => $mm[1],
                            'net_pay' => $it->net_pay,
                            'distribution_status' => 'sent',
                            'released_at' => $now,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                    $this->insertChunked('payslips', $slipRows);
                }
            }
        }

        // Suppliers, Products, Daily Sales, DS Branch Monthly Performance, DS Demand History
        $supRows = [];
        for ($s = 1; $s <= 6; $s++) {
            $c = self::CITY_POOL[$s % count(self::CITY_POOL)][0];
            $supRows[] = [
                'tenant_id' => $tid,
                'code' => "{$code}-SUP-0{$s}",
                'name' => "Mitra Pemasok {$code} {$s}",
                'city' => $c,
                'status' => 'active',
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('suppliers', $supRows);

        $prodRows = [];
        for ($p = 1; $p <= 15; $p++) {
            $cost = mt_rand(25, 180) * 1_000;
            $prodRows[] = [
                'tenant_id' => $tid,
                'code' => "{$code}-PRD-" . str_pad((string) $p, 3, '0', STR_PAD_LEFT),
                'category_code' => 'CAT-0' . (1 + ($p % 4)),
                'name' => "Produk {$spec['industry']} #{$p}",
                'unit_price' => (int) ($cost * 1.35),
                'unit_cost' => $cost,
                'supplier_code' => "{$code}-SUP-0" . (1 + ($p % 6)),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('products', $prodRows);

        $salesRows = [];
        $dsMonthlyRows = [];
        $dsDemandRows = [];
        $perfRecRows = [];
        foreach ($branches as $br) {
            foreach ($monthsMeta as $mIdx => $mm) {
                $mSales = mt_rand(180, 520) * 1_000_000;
                $mTx = mt_rand(900, 3200);
                $brCount = max(8, $empList->where('branch_id', $br->id)->count());
                $dsMonthlyRows[] = [
                    'tenant_id' => $tid,
                    'branch_id' => $br->id,
                    'month' => $mm[0],
                    'total_employees' => $brCount,
                    'sales_total' => $mSales,
                    'transaction_count' => $mTx,
                    'absence_rate' => round(mt_rand(15, 55) / 10, 1),
                    'overtime_hours' => mt_rand(20, 95),
                    'labor_cost' => $brCount * $spec['salary_base'],
                    'productivity_index' => round(max(72.0, min(98.0, (float) $br->kpi_score - 1.5 + 0.3 * $mIdx)), 1),
                    'customer_service_score' => round(mt_rand(820, 960) / 10, 1),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $dsDemandRows[] = [
                    'tenant_id' => $tid,
                    'branch_id' => $br->id,
                    'record_date' => "{$mm[0]}-15",
                    'month' => (int) substr($mm[0], 5, 2),
                    'daily_sales' => round($mSales / 26, 2),
                    'transaction_count' => (int) ($mTx / 26),
                    'customer_volume' => (int) ($mTx / 20),
                    'scheduled_employee_count' => $brCount,
                    'actual_employee_count' => max(1, $brCount - mt_rand(0, 2)),
                    'absent_employee_count' => mt_rand(0, 2),
                    'overtime_hours' => mt_rand(2, 10),
                    'workload_index' => round(mt_rand(78, 118) / 100, 2),
                    'target_staff_required' => $brCount + mt_rand(-1, 3),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            for ($d = 1; $d <= 15; $d++) {
                $salesRows[] = [
                    'tenant_id' => $tid,
                    'branch_id' => $br->id,
                    'sales_date' => sprintf('2026-12-%02d', $d),
                    'transaction_count' => mt_rand(40, 160),
                    'customer_volume' => mt_rand(55, 220),
                    'total_sales' => mt_rand(12, 48) * 1_000_000,
                    'is_promo' => ($d % 5 === 0),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }
        $this->insertChunked('ds_branch_monthly_performance', $dsMonthlyRows);
        $this->insertChunked('ds_workforce_demand_history', $dsDemandRows);
        $this->insertChunked('daily_sales', $salesRows);

        foreach ($activeEmps->take(60) as $emp) {
            $ach = round(mt_rand(780, 990) / 10, 1);
            $perfRecRows[] = [
                'tenant_id' => $tid,
                'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id,
                'evaluation_period' => '2026-12',
                'kpi_code' => 'KPI-OPS-01',
                'target_value' => 100,
                'actual_value' => $ach,
                'achievement_pct' => $ach,
                'status' => $ach >= 85 ? 'exceeds' : 'meets',
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('employee_performance_records', $perfRecRows);

        // Budgets, Expenses, Reimbursements, Requisitions, Candidates, Trainings, Tasks, Inventory, Integrations
        $budgetRows = [];
        $expRows = [];
        $reimbRows = [];
        $reqRows = [];
        $candRows = [];
        $taskRows = [];
        $invRows = [];
        foreach (array_slice($branches, 0, 6) as $bIdx => $br) {
            $alloc = mt_rand(250, 750) * 1_000_000;
            $budgetRows[] = [
                'tenant_id' => $tid,
                'branch_id' => $br->id,
                'department_id' => $depts[$bIdx % count($depts)]->id,
                'fiscal_year' => 2026,
                'name' => "Anggaran SDM {$br->name}",
                'allocated_amount' => $alloc,
                'committed_amount' => round($alloc * 0.75, 2),
                'actual_spent' => round($alloc * 0.68, 2),
                'status' => 'active',
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $expRows[] = [
                'tenant_id' => $tid,
                'branch_id' => $br->id,
                'submitted_by_user_id' => $adminUser->id,
                'category' => 'Operasional Cabang',
                'title' => "Biaya Operasional {$br->name}",
                'amount' => mt_rand(5, 25) * 1_000_000,
                'expense_date' => '2026-12-10',
                'reference_no' => "{$code}-EXP-0{$bIdx}",
                'status' => $bIdx % 2 === 0 ? 'approved' : 'submitted',
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $emp = $activeEmps[$bIdx % $activeEmps->count()];
            $reimbRows[] = [
                'tenant_id' => $tid,
                'employee_id' => $emp->id,
                'branch_id' => $br->id,
                'category' => 'Transportasi Dinas',
                'title' => "Klaim Perjalanan {$br->city}",
                'amount' => mt_rand(3, 18) * 100_000,
                'claim_date' => '2026-12-12',
                'status' => 'approved',
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $reqRows[] = [
                'tenant_id' => $tid,
                'branch_id' => $br->id,
                'department_id' => $depts[$bIdx % count($depts)]->id,
                'position_title' => $positions[$bIdx % count($positions)]->title,
                'headcount_needed' => mt_rand(2, 6),
                'candidates_count' => mt_rand(5, 18),
                'stage' => $bIdx % 2 === 0 ? 'interview' : 'screening',
                'status' => 'open',
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $candRows[] = [
                'tenant_id' => $tid,
                'candidate_code' => "{$code}-CND-0{$bIdx}",
                'full_name' => 'Kandidat ' . self::FIRST_NAMES[$bIdx % count(self::FIRST_NAMES)] . ' ' . self::LAST_NAMES[$bIdx % count(self::LAST_NAMES)],
                'email' => "kandidat{$bIdx}@{$slug}.co.id",
                'education' => 'S1',
                'status' => 'interview',
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $taskRows[] = [
                'tenant_id' => $tid,
                'branch_id' => $br->id,
                'employee_id' => $emp->id,
                'task_code' => "{$code}-TSK-0{$bIdx}",
                'title' => "Audit Operasional {$br->name}",
                'due_date' => '2026-12-20',
                'status' => $bIdx % 3 === 0 ? 'completed' : 'in_progress',
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $invRows[] = [
                'tenant_id' => $tid,
                'branch_id' => $br->id,
                'balance_code' => "{$code}-INV-0{$bIdx}",
                'inventory_item_code' => "{$code}-PRD-001",
                'quantity_on_hand' => mt_rand(40, 300),
                'as_of_date' => '2026-12-15',
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        $this->insertChunked('budgets', $budgetRows);
        $this->insertChunked('expenses', $expRows);
        $this->insertChunked('reimbursements', $reimbRows);
        $this->insertChunked('requisitions', $reqRows);
        $this->insertChunked('candidates', $candRows);
        $this->insertChunked('operational_tasks', $taskRows);
        $this->insertChunked('inventory_balances', $invRows);

        DB::table('training_courses')->insert([
            ['tenant_id' => $tid, 'title' => "Keselamatan Kerja & SOP {$spec['industry']}", 'category' => 'Kepatuhan', 'mandatory' => true, 'enrolled_count' => $activeEmps->count(), 'completion_rate' => round(mt_rand(860, 975) / 10, 1), 'status' => 'active', 'created_at' => $now, 'updated_at' => $now],
            ['tenant_id' => $tid, 'title' => 'Kepemimpinan Supervisor Operasional', 'category' => 'Manajerial', 'mandatory' => false, 'enrolled_count' => 24, 'completion_rate' => round(mt_rand(790, 940) / 10, 1), 'status' => 'active', 'created_at' => $now, 'updated_at' => $now],
        ]);

        DB::table('integration_connections')->insert([
            ['tenant_id' => $tid, 'provider' => "Biometric Absensi {$code}", 'category' => 'attendance', 'status' => 'connected', 'last_sync_at' => $now, 'records_synced' => count($attRows), 'sync_frequency' => 'Harian', 'created_at' => $now, 'updated_at' => $now],
            ['tenant_id' => $tid, 'provider' => "ERP & Keuangan {$code}", 'category' => 'payroll', 'status' => 'connected', 'last_sync_at' => $now, 'records_synced' => count($salesRows), 'sync_frequency' => 'Harian', 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    private function insertChunked(string $table, array $rows, int $chunkSize = 200): void
    {
        foreach (array_chunk($rows, $chunkSize) as $chunk) {
            DB::table($table)->insert($chunk);
        }
    }
}
