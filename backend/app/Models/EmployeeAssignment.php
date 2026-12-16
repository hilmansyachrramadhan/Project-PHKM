<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmployeeAssignment extends Model
{
    protected $fillable = [
        'tenant_id', 'employee_id', 'branch_id', 'department_id',
        'position_id', 'effective_date', 'reason', 'changed_by_user_id',
    ];

    protected function casts(): array
    {
        return ['effective_date' => 'date'];
    }
}
