<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShiftDefinition extends Model
{
    protected $fillable = ['tenant_id', 'code', 'name', 'start_time', 'end_time', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }
}
