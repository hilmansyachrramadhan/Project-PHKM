<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payslip extends Model
{
    protected $fillable = [
        'tenant_id', 'payroll_run_id', 'payroll_item_id', 'employee_id',
        'slip_number', 'period_label', 'net_pay', 'distribution_status', 'released_at',
    ];

    protected function casts(): array
    {
        return ['net_pay' => 'decimal:2', 'released_at' => 'datetime'];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(PayrollItem::class, 'payroll_item_id');
    }
}
