<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Recruitment candidate talent profile stored per tenant. */
class Candidate extends Model
{
    protected $fillable = [
        'tenant_id',
        'branch_id',
        'requisition_id',
        'candidate_code',
        'full_name',
        'email',
        'phone',
        'position_of_interest',
        'education',
        'experience',
        'source',
        'cv_filename',
        'cv_mime',
        'cv_content',
        'hr_notes',
        'registered_by',
        'registered_at',
        'status',
        'hired_employee_id',
    ];

    protected $hidden = ['cv_content'];

    protected $appends = ['has_cv_file'];

    protected function casts(): array
    {
        return [
            'registered_at' => 'datetime',
        ];
    }

    public function getHasCvFileAttribute(): bool
    {
        if (array_key_exists('has_cv_file', $this->attributes)) {
            return (bool) $this->attributes['has_cv_file'];
        }

        return !empty($this->attributes['cv_content'] ?? null);
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function requisition(): BelongsTo
    {
        return $this->belongsTo(Requisition::class);
    }

    public function hiredEmployee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'hired_employee_id');
    }
}
