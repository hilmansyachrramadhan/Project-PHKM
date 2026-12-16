<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('code');
            $table->string('name');
            $table->string('city');
            $table->string('status')->default('active');
            $table->timestamps();
            $table->unique(['tenant_id', 'code']);
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('code');
            $table->string('category_code');
            $table->string('name');
            $table->decimal('unit_price', 15, 2);
            $table->decimal('unit_cost', 15, 2);
            $table->string('supplier_code');
            $table->timestamps();
            $table->unique(['tenant_id', 'code']);
        });

        Schema::create('inventory_balances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('balance_code');
            $table->string('inventory_item_code');
            $table->integer('quantity_on_hand');
            $table->date('as_of_date');
            $table->timestamps();
        });

        Schema::create('operational_tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->string('task_code');
            $table->string('title');
            $table->date('due_date');
            $table->string('status');
            $table->timestamps();
        });

        Schema::create('daily_sales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->date('sales_date');
            $table->unsignedInteger('transaction_count');
            $table->unsignedInteger('customer_volume');
            $table->decimal('total_sales', 18, 2);
            $table->boolean('is_promo')->default(false);
            $table->timestamps();
            $table->index(['tenant_id', 'branch_id', 'sales_date']);
        });

        Schema::create('overtime_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('overtime_code');
            $table->date('overtime_date');
            $table->string('start_time', 10);
            $table->string('end_time', 10);
            $table->decimal('total_hours', 5, 2);
            $table->string('overtime_type');
            $table->string('approval_status');
            $table->decimal('estimated_cost', 15, 2);
            $table->decimal('actual_cost', 15, 2);
            $table->timestamps();
            $table->index(['tenant_id', 'overtime_date']);
        });

        Schema::create('employee_performance_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('evaluation_period', 7);
            $table->string('kpi_code');
            $table->decimal('target_value', 8, 2);
            $table->decimal('actual_value', 8, 2);
            $table->decimal('achievement_pct', 8, 2);
            $table->string('status');
            $table->timestamps();
            $table->index(['tenant_id', 'evaluation_period']);
        });

        Schema::create('candidates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('candidate_code');
            $table->string('full_name');
            $table->string('email');
            $table->string('education');
            $table->string('status');
            $table->foreignId('hired_employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('purchase_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('request_code');
            $table->date('request_date');
            $table->string('category');
            $table->decimal('amount', 15, 2);
            $table->string('status');
            $table->timestamps();
        });

        Schema::create('vendor_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('payment_code');
            $table->string('purchase_request_code');
            $table->string('supplier_code');
            $table->date('payment_date');
            $table->decimal('amount', 15, 2);
            $table->string('status');
            $table->timestamps();
        });

        Schema::create('financial_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('transaction_code');
            $table->string('reference_code');
            $table->date('transaction_date');
            $table->string('category');
            $table->decimal('amount', 15, 2);
            $table->string('status');
            $table->timestamps();
        });

        Schema::create('document_metadata', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->string('document_code');
            $table->string('doc_type');
            $table->string('file_name');
            $table->string('storage_tier');
            $table->date('uploaded_date');
            $table->timestamps();
        });

        Schema::create('workflow_instances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('instance_code');
            $table->string('workflow_def_code');
            $table->string('status');
            $table->date('created_date');
            $table->timestamps();
        });

        Schema::create('notification_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('notification_code');
            $table->string('event_type');
            $table->string('delivery_status');
            $table->date('sent_date');
            $table->timestamps();
        });

        Schema::create('ds_workforce_demand_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->date('record_date');
            $table->unsignedTinyInteger('month');
            $table->decimal('daily_sales', 18, 2);
            $table->unsignedInteger('transaction_count');
            $table->unsignedInteger('customer_volume');
            $table->unsignedInteger('scheduled_employee_count');
            $table->unsignedInteger('actual_employee_count');
            $table->unsignedInteger('absent_employee_count');
            $table->decimal('overtime_hours', 8, 2);
            $table->decimal('workload_index', 8, 2);
            $table->unsignedInteger('target_staff_required');
            $table->timestamps();
            $table->index(['tenant_id', 'branch_id', 'record_date'], 'ds_demand_idx');
        });

        Schema::create('ds_branch_monthly_performance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('month', 7);
            $table->unsignedInteger('total_employees');
            $table->decimal('sales_total', 18, 2);
            $table->unsignedInteger('transaction_count');
            $table->decimal('absence_rate', 6, 4);
            $table->decimal('overtime_hours', 8, 2);
            $table->decimal('labor_cost', 18, 2);
            $table->decimal('productivity_index', 6, 2);
            $table->decimal('customer_service_score', 6, 2);
            $table->timestamps();
            $table->index(['tenant_id', 'branch_id', 'month'], 'ds_branch_perf_idx');
        });
    }

    public function down(): void
    {
        foreach ([
            'ds_branch_monthly_performance', 'ds_workforce_demand_history',
            'notification_logs', 'workflow_instances', 'document_metadata',
            'financial_transactions', 'vendor_payments', 'purchase_requests',
            'candidates', 'employee_performance_records', 'overtime_records',
            'daily_sales', 'operational_tasks', 'inventory_balances', 'products', 'suppliers',
        ] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
