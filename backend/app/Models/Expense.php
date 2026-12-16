<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    protected $fillable = [
        'tenant_id', 'branch_id', 'submitted_by_user_id', 'category', 'title',
        'amount', 'expense_date', 'reference_no', 'status', 'approved_by_user_id', 'paid_by_user_id',
    ];

    protected function casts(): array
    {
        return ['expense_date' => 'date', 'amount' => 'decimal:2'];
    }
}
