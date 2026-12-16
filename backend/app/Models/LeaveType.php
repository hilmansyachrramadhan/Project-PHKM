<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LeaveType extends Model
{
    protected $fillable = ['tenant_id', 'code', 'name', 'annual_quota', 'allow_negative'];

    protected function casts(): array
    {
        return ['allow_negative' => 'boolean'];
    }
}
