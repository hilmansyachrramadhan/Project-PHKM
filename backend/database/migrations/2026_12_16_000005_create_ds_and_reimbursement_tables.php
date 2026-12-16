<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('model_registries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('model_key');
            $table->string('model_name');
            $table->string('model_version');
            $table->string('use_case');
            $table->string('algorithm');
            $table->string('stage')->default('production'); // staging, production, archived
            $table->string('primary_metric_label');
            $table->string('primary_metric_value');
            $table->decimal('drift_psi', 5, 3)->default(0.050);
            $table->string('approval_status')->default('approved');
            $table->timestamp('last_trained_at')->nullable();
            $table->timestamps();
        });

        Schema::create('prediction_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('requested_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('job_id');
            $table->string('model_key');
            $table->string('model_version');
            $table->string('dataset_reference')->nullable();
            $table->string('status')->default('completed');
            $table->json('results');
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'model_key', 'created_at']);
        });

        Schema::create('reimbursements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('category');
            $table->string('title');
            $table->decimal('amount', 15, 2);
            $table->date('claim_date');
            $table->string('receipt_reference')->nullable();
            $table->string('status')->default('submitted'); // submitted, reviewed, approved, paid, rejected
            $table->foreignId('reviewed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('paid_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reimbursements');
        Schema::dropIfExists('prediction_runs');
        Schema::dropIfExists('model_registries');
    }
};
