<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Reimbursement extends Model
{
    protected $fillable = [
        'tenant_id', 'employee_id', 'branch_id', 'category', 'title',
        'amount', 'claim_date', 'receipt_reference', 'status',
        'reviewed_by_user_id', 'paid_by_user_id',
    ];

    protected function casts(): array
    {
        return ['claim_date' => 'date', 'amount' => 'decimal:2'];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
