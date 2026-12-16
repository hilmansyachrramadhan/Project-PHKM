<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ImportBatch extends Model
{
    protected $fillable = [
        'tenant_id', 'uploaded_by_user_id', 'source_name', 'target_entity',
        'total_rows', 'valid_rows', 'error_rows', 'status',
        'preview_rows', 'errors_summary', 'committed_at',
    ];

    protected function casts(): array
    {
        return [
            'preview_rows' => 'array',
            'errors_summary' => 'array',
            'committed_at' => 'datetime',
        ];
    }
}
