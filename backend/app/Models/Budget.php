<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Budget extends Model
{
    protected $fillable = [
        'tenant_id', 'branch_id', 'department_id', 'fiscal_year',
        'name', 'allocated_amount', 'committed_amount', 'actual_spent', 'status',
    ];
}
