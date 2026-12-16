<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TrainingCourse extends Model
{
    protected $fillable = ['tenant_id', 'title', 'category', 'mandatory', 'enrolled_count', 'completion_rate', 'status'];

    protected function casts(): array
    {
        return ['mandatory' => 'boolean'];
    }
}
