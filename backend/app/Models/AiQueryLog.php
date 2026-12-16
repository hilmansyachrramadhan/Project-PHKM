<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiQueryLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'tenant_id', 'actor_user_id', 'intent_key', 'question',
        'sql_template_name', 'rows_returned', 'duration_ms',
    ];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }
}
