<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('patients');

        if (Schema::hasTable('master_menus')) {
            DB::table('master_menus')
                ->where('path', '/master-pasien')
                ->update([
                    'path' => '/master-karyawan',
                    'label' => 'Master Data Karyawan',
                    'icon' => 'badge',
                    'permission' => 'hr.employee.view',
                    'updated_at' => now(),
                ]);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('master_menus')) {
            DB::table('master_menus')
                ->where('path', '/master-karyawan')
                ->update([
                    'path' => '/master-pasien',
                    'label' => 'Master Data Pasien',
                    'icon' => 'personal_injury',
                    'permission' => 'hr.organization.view',
                    'updated_at' => now(),
                ]);
        }
    }
};
