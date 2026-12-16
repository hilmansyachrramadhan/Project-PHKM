<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AttendanceEvent extends Model
{
    protected $fillable = [
        'tenant_id', 'employee_id', 'branch_id', 'event_date',
        'check_in_time', 'check_out_time', 'status', 'late_minutes',
        'overtime_minutes', 'source', 'idempotency_key', 'notes',
    ];

    protected function casts(): array
    {
        return ['event_date' => 'date'];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}
