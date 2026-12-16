<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        $updates = [
            '/integrasi-api' => 'admin.system.manage',
            '/gudang-data' => 'admin.system.manage',
            '/pemantauan-model' => 'admin.system.manage',
            '/prediksi-turnover' => 'hr.performance.view',
            '/peramalan-sdm' => 'hr.performance.view',
            '/segmentasi-tenaga-kerja' => 'hr.performance.view',
        ];

        foreach ($updates as $path => $permission) {
            DB::table('master_menus')
                ->where('path', $path)
                ->update(['permission' => $permission, 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        $revert = [
            '/integrasi-api',
            '/gudang-data',
            '/pemantauan-model',
            '/prediksi-turnover',
            '/peramalan-sdm',
            '/segmentasi-tenaga-kerja',
        ];

        DB::table('master_menus')
            ->whereIn('path', $revert)
            ->update(['permission' => 'analytics.dashboard.view', 'updated_at' => now()]);
    }
};
