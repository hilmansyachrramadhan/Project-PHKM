<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Position extends Model
{
    protected $fillable = [
        'tenant_id', 'department_id', 'code', 'title', 'job_family',
        'job_level', 'headcount_target', 'base_salary_min', 'base_salary_max', 'status',
    ];

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }
}
