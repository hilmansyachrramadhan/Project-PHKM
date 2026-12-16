<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class IntegrationConnection extends Model
{
    protected $fillable = [
        'tenant_id', 'provider', 'category', 'status',
        'last_sync_at', 'records_synced', 'sync_frequency',
    ];

    protected function casts(): array
    {
        return ['last_sync_at' => 'datetime'];
    }
}
