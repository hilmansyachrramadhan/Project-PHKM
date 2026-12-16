<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PayrollPeriod extends Model
{
    protected $fillable = ['tenant_id', 'code', 'name', 'start_date', 'end_date', 'pay_date', 'status'];

    protected function casts(): array
    {
        return ['start_date' => 'date', 'end_date' => 'date', 'pay_date' => 'date'];
    }
}
