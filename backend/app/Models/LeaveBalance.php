<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LeaveBalance extends Model
{
    protected $fillable = ['tenant_id', 'employee_id', 'leave_type_id', 'year', 'entitled_days', 'used_days'];
}
