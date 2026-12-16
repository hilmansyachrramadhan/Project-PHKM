<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PayrollItem extends Model
{
    protected $fillable = [
        'tenant_id', 'payroll_run_id', 'employee_id', 'base_salary', 'allowances',
        'overtime_pay', 'gross_pay', 'tax_pph21', 'bpjs_deduction', 'net_pay', 'anomalies',
    ];

    protected function casts(): array
    {
        return [
            'base_salary' => 'decimal:2',
            'allowances' => 'decimal:2',
            'overtime_pay' => 'decimal:2',
            'gross_pay' => 'decimal:2',
            'tax_pph21' => 'decimal:2',
            'bpjs_deduction' => 'decimal:2',
            'net_pay' => 'decimal:2',
            'anomalies' => 'array',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
