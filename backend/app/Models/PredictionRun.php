<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PredictionRun extends Model
{
    protected $fillable = [
        'tenant_id', 'requested_by_user_id', 'job_id', 'model_key',
        'model_version', 'dataset_reference', 'status', 'results', 'metadata',
    ];

    protected function casts(): array
    {
        return ['results' => 'array', 'metadata' => 'array'];
    }
}
