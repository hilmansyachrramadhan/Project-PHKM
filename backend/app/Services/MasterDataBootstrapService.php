<?php

namespace App\Services;

use App\Models\MasterMenu;
use App\Models\ShiftDefinition;

class MasterDataBootstrapService
{
    public const DEFAULT_MENUS = [
        ['path' => '/', 'label' => 'Ringkasan Eksekutif', 'group_name' => 'Ringkasan', 'icon' => 'dashboard', 'permission' => 'analytics.dashboard.view', 'sort_order' => 10],
        ['path' => '/intelijen-cabang', 'label' => 'Intelijen Cabang', 'group_name' => 'Pusat Intelijen', 'icon' => 'apartment', 'permission' => 'analytics.dashboard.view', 'sort_order' => 20],
        ['path' => '/akar-masalah-cabang', 'label' => 'Akar Masalah Cabang', 'group_name' => 'Pusat Intelijen', 'icon' => 'troubleshoot', 'permission' => 'analytics.dashboard.view', 'sort_order' => 30],
        ['path' => '/analis-ai', 'label' => 'Analis Data AI', 'group_name' => 'Pusat Intelijen', 'icon' => 'chat_spark', 'permission' => 'analytics.dashboard.view', 'sort_order' => 40],
        ['path' => '/deteksi-anomali', 'label' => 'Deteksi Anomali', 'group_name' => 'Pusat Intelijen', 'icon' => 'warning', 'permission' => 'analytics.dashboard.view', 'sort_order' => 50],
        ['path' => '/prediksi-turnover', 'label' => 'Prediksi Turnover', 'group_name' => 'Pusat Intelijen', 'icon' => 'person_off', 'permission' => 'analytics.dashboard.view', 'sort_order' => 60],
        ['path' => '/peramalan-sdm', 'label' => 'Peramalan Kebutuhan SDM', 'group_name' => 'Pusat Intelijen', 'icon' => 'groups_2', 'permission' => 'analytics.dashboard.view', 'sort_order' => 70],
        ['path' => '/peramalan-gaji', 'label' => 'Peramalan Biaya Gaji', 'group_name' => 'Pusat Intelijen', 'icon' => 'payments', 'permission' => 'finance.payroll.view', 'sort_order' => 80],
        ['path' => '/peramalan-produktivitas', 'label' => 'Peramalan Produktivitas', 'group_name' => 'Pusat Intelijen', 'icon' => 'trending_up', 'permission' => 'analytics.dashboard.view', 'sort_order' => 90],
        ['path' => '/prediksi-kinerja-cabang', 'label' => 'Prediksi Kinerja Cabang', 'group_name' => 'Pusat Intelijen', 'icon' => 'query_stats', 'permission' => 'analytics.dashboard.view', 'sort_order' => 100],
        ['path' => '/segmentasi-tenaga-kerja', 'label' => 'Segmentasi Tenaga Kerja', 'group_name' => 'Pusat Intelijen', 'icon' => 'bubble_chart', 'permission' => 'analytics.dashboard.view', 'sort_order' => 110],
        ['path' => '/karyawan', 'label' => 'Direktori Karyawan', 'group_name' => 'Tenaga Kerja', 'icon' => 'groups', 'permission' => 'hr.employee.view', 'sort_order' => 120],
        ['path' => '/profil-karyawan', 'label' => 'Profil Karyawan', 'group_name' => 'Tenaga Kerja', 'icon' => 'badge', 'permission' => 'hr.employee.view', 'sort_order' => 130],
        ['path' => '/struktur-organisasi', 'label' => 'Struktur Organisasi', 'group_name' => 'Tenaga Kerja', 'icon' => 'account_tree', 'permission' => 'hr.organization.view', 'sort_order' => 140],
        ['path' => '/posisi-jabatan', 'label' => 'Posisi & Jabatan', 'group_name' => 'Tenaga Kerja', 'icon' => 'work', 'permission' => 'hr.organization.view', 'sort_order' => 150],
        ['path' => '/rekrutmen', 'label' => 'Rekrutmen & Talenta', 'group_name' => 'Tenaga Kerja', 'icon' => 'person_add', 'permission' => 'hr.recruitment.view', 'sort_order' => 160],
        ['path' => '/penjadwalan-shift', 'label' => 'Penjadwalan & Shift', 'group_name' => 'Tenaga Kerja', 'icon' => 'calendar_month', 'permission' => 'hr.schedule.view', 'sort_order' => 170],
        ['path' => '/kehadiran-lembur', 'label' => 'Kehadiran & Lembur', 'group_name' => 'Tenaga Kerja', 'icon' => 'fact_check', 'permission' => 'hr.attendance.view', 'sort_order' => 180],
        ['path' => '/manajemen-cuti', 'label' => 'Manajemen Cuti', 'group_name' => 'Tenaga Kerja', 'icon' => 'event_available', 'permission' => 'hr.leave.view', 'sort_order' => 190],
        ['path' => '/pelatihan-kompetensi', 'label' => 'Pelatihan & Kompetensi', 'group_name' => 'Tenaga Kerja', 'icon' => 'school', 'permission' => 'hr.training.view', 'sort_order' => 200],
        ['path' => '/proses-penggajian', 'label' => 'Proses & Validasi Payroll', 'group_name' => 'Penggajian & Keuangan', 'icon' => 'account_balance_wallet', 'permission' => 'finance.payroll.view', 'sort_order' => 210],
        ['path' => '/struktur-gaji', 'label' => 'Struktur Gaji & Pajak', 'group_name' => 'Penggajian & Keuangan', 'icon' => 'receipt_long', 'permission' => 'finance.budget.view', 'sort_order' => 220],
        ['path' => '/slip-gaji', 'label' => 'Manajemen Slip Gaji', 'group_name' => 'Penggajian & Keuangan', 'icon' => 'description', 'permission' => 'finance.payroll.view', 'sort_order' => 230],
        ['path' => '/master-data', 'label' => 'Master Data Menu & Inti', 'group_name' => 'Master Data', 'icon' => 'dataset', 'permission' => 'hr.organization.view', 'sort_order' => 240],
        ['path' => '/master-karyawan', 'label' => 'Master Data Karyawan', 'group_name' => 'Master Data', 'icon' => 'badge', 'permission' => 'hr.employee.view', 'sort_order' => 245],
        ['path' => '/integrasi-api', 'label' => 'Integrasi & Koneksi API', 'group_name' => 'Platform Data & ML', 'icon' => 'sync', 'permission' => 'analytics.dashboard.view', 'sort_order' => 250],
        ['path' => '/wizard-impor', 'label' => 'Wizard Impor Data', 'group_name' => 'Platform Data & ML', 'icon' => 'upload_file', 'permission' => 'hr.employee.create', 'sort_order' => 260],
        ['path' => '/gudang-data', 'label' => 'Gudang Data & Feature Store', 'group_name' => 'Platform Data & ML', 'icon' => 'database', 'permission' => 'analytics.dashboard.view', 'sort_order' => 270],
        ['path' => '/pemantauan-model', 'label' => 'Pemantauan Model ML', 'group_name' => 'Platform Data & ML', 'icon' => 'model_training', 'permission' => 'analytics.dashboard.view', 'sort_order' => 280],
        ['path' => '/pengaturan-akses', 'label' => 'Pengaturan Akses (RBAC)', 'group_name' => 'Pengaturan Akses', 'icon' => 'admin_panel_settings', 'permission' => 'admin.role.view', 'sort_order' => 290],
    ];

    public const DEFAULT_SHIFTS = [
        ['code' => 'SHF-DAY', 'name' => 'Day Office Shift', 'start_time' => '09:00', 'end_time' => '17:00'],
        ['code' => 'SHF-MORN', 'name' => 'Morning Shift', 'start_time' => '07:00', 'end_time' => '15:00'],
        ['code' => 'SHF-AFT', 'name' => 'Afternoon Shift', 'start_time' => '14:00', 'end_time' => '22:00'],
        ['code' => 'SHF-NIGHT', 'name' => 'Night Operational Shift', 'start_time' => '22:00', 'end_time' => '06:00'],
        ['code' => 'SHF-FLEX', 'name' => 'Flexible Office Hours', 'start_time' => '08:00', 'end_time' => '16:00'],
        ['code' => 'SHF-PART', 'name' => 'Part-Time Shift', 'start_time' => '10:00', 'end_time' => '16:00'],
        ['code' => 'LIBUR', 'name' => 'Libur Terjadwal', 'start_time' => '00:00', 'end_time' => '00:00'],
    ];

    public function ensureDefaultsForTenant(int $tenantId): void
    {
        if (MasterMenu::where('tenant_id', $tenantId)->count() === 0) {
            $now = now();
            $rows = array_map(fn (array $m) => array_merge($m, [
                'tenant_id' => $tenantId,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]), self::DEFAULT_MENUS);
            MasterMenu::insert($rows);
        }

        if (ShiftDefinition::where('tenant_id', $tenantId)->count() === 0) {
            $now = now();
            $rows = array_map(fn (array $s) => array_merge($s, [
                'tenant_id' => $tenantId,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]), self::DEFAULT_SHIFTS);
            ShiftDefinition::insert($rows);
        }
    }
}
