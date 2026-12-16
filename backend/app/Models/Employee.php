<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Employee extends Model
{
    protected $fillable = [
        'tenant_id', 'user_id', 'branch_id', 'department_id', 'position_id',
        'manager_employee_id', 'employee_number', 'full_name', 'email', 'phone',
        'employment_type', 'work_pattern', 'status', 'joined_at', 'base_salary', 'npwp',
    ];

    protected function casts(): array
    {
        return [
            'joined_at' => 'date',
            'base_salary' => 'decimal:2',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function position(): BelongsTo
    {
        return $this->belongsTo(Position::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(EmployeeAssignment::class);
    }
}
