<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('candidates', function (Blueprint $table) {
            $table->text('phone')->nullable()->after('email');
            $table->text('position_of_interest')->nullable()->after('phone');
            $table->text('experience')->nullable()->after('education');
            $table->text('source')->nullable()->after('experience');
            $table->text('cv_filename')->nullable()->after('source');
            $table->text('cv_mime')->nullable()->after('cv_filename');
            $table->text('cv_content')->nullable()->after('cv_mime');
            $table->text('hr_notes')->nullable()->after('cv_content');
            $table->text('registered_by')->nullable()->after('hr_notes');
            $table->timestamp('registered_at')->nullable()->after('registered_by');

            $table->index(['tenant_id', 'candidate_code'], 'candidates_tenant_code_idx');
            $table->index(['tenant_id', 'registered_at'], 'candidates_tenant_registered_idx');
        });
    }

    public function down(): void
    {
        Schema::table('candidates', function (Blueprint $table) {
            $table->dropIndex('candidates_tenant_code_idx');
            $table->dropIndex('candidates_tenant_registered_idx');
            $table->dropColumn([
                'phone',
                'position_of_interest',
                'experience',
                'source',
                'cv_filename',
                'cv_mime',
                'cv_content',
                'hr_notes',
                'registered_by',
                'registered_at',
            ]);
        });
    }
};
