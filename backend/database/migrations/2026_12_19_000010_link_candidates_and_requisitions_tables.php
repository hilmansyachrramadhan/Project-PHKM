<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('requisitions', function (Blueprint $table) {
            $table->foreignId('position_id')->nullable()->after('department_id')->constrained('positions')->nullOnDelete();
            $table->text('reason')->nullable()->after('status');
            $table->index('position_id', 'requisitions_position_id_idx');
        });

        Schema::table('candidates', function (Blueprint $table) {
            $table->foreignId('requisition_id')->nullable()->after('tenant_id')->constrained('requisitions')->nullOnDelete();
            $table->index('requisition_id', 'candidates_requisition_id_idx');
            $table->index('hired_employee_id', 'candidates_hired_employee_idx');
        });
    }

    public function down(): void
    {
        Schema::table('candidates', function (Blueprint $table) {
            $table->dropIndex('candidates_requisition_id_idx');
            $table->dropIndex('candidates_hired_employee_idx');
            $table->dropConstrainedForeignId('requisition_id');
        });

        Schema::table('requisitions', function (Blueprint $table) {
            $table->dropIndex('requisitions_position_id_idx');
            $table->dropConstrainedForeignId('position_id');
            $table->dropColumn('reason');
        });
    }
};
