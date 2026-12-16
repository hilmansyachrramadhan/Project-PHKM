<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ShiftAssignment extends Model
{
    protected $fillable = [
        'tenant_id', 'employee_id', 'branch_id', 'shift_date',
        'shift_code', 'start_time', 'end_time', 'status', 'version',
    ];

    protected function casts(): array
    {
        return ['shift_date' => 'date'];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
