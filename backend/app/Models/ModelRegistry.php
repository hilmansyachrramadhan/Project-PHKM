<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ModelRegistry extends Model
{
    protected $fillable = [
        'tenant_id', 'model_key', 'model_name', 'model_version', 'use_case',
        'algorithm', 'stage', 'primary_metric_label', 'primary_metric_value',
        'drift_psi', 'approval_status', 'last_trained_at',
    ];

    protected function casts(): array
    {
        return ['last_trained_at' => 'datetime'];
    }
}
