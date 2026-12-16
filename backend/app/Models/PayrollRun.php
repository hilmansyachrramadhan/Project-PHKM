<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PayrollRun extends Model
{
    protected $fillable = [
        'tenant_id', 'payroll_period_id', 'branch_id', 'run_number', 'status',
        'employee_count', 'total_gross', 'total_deductions', 'total_net',
        'prepared_by_user_id', 'calculated_by_user_id', 'validated_by_user_id',
        'approved_by_user_id', 'paid_by_user_id', 'calculated_at', 'approved_at',
        'paid_at', 'payment_idempotency_key', 'payment_reference', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'total_gross' => 'decimal:2',
            'total_deductions' => 'decimal:2',
            'total_net' => 'decimal:2',
            'calculated_at' => 'datetime',
            'approved_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(PayrollPeriod::class, 'payroll_period_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PayrollItem::class);
    }
}
