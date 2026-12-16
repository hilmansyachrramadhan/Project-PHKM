<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        $paths = [
            '/master-data',
            '/master-karyawan',
            '/wizard-impor',
            '/deteksi-anomali',
            '/prediksi-turnover',
            '/peramalan-sdm',
            '/peramalan-gaji',
            '/peramalan-produktivitas',
            '/prediksi-kinerja-cabang',
            '/segmentasi-tenaga-kerja',
        ];

        DB::table('master_menus')
            ->whereIn('path', $paths)
            ->update(['permission' => 'admin.system.manage', 'updated_at' => now()]);
    }

    public function down(): void
    {
        $revert = [
            '/master-data' => 'hr.organization.view',
            '/master-karyawan' => 'hr.employee.view',
            '/wizard-impor' => 'hr.employee.create',
            '/deteksi-anomali' => 'analytics.dashboard.view',
            '/prediksi-turnover' => 'hr.performance.view',
            '/peramalan-sdm' => 'hr.performance.view',
            '/peramalan-gaji' => 'finance.payroll.view',
            '/peramalan-produktivitas' => 'analytics.dashboard.view',
            '/prediksi-kinerja-cabang' => 'analytics.dashboard.view',
            '/segmentasi-tenaga-kerja' => 'hr.performance.view',
        ];

        foreach ($revert as $path => $permission) {
            DB::table('master_menus')
                ->where('path', $path)
                ->update(['permission' => $permission, 'updated_at' => now()]);
        }
    }
};
