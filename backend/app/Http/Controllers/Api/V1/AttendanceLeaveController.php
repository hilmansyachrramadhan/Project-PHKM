<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AttendanceEvent;
use App\Models\Employee;
use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\ShiftAssignment;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class AttendanceLeaveController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private AuditLogger $audit,
    ) {}

    public function attendanceIndex(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $query = AttendanceEvent::query()->with(['employee:id,employee_number,full_name,department_id', 'branch:id,name']);
        $this->scope->applyScope($query, $request->user(), $tenantId, '', 'branch_id', null, null);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('branch_id')) {
            $query->where('branch_id', (int) $request->input('branch_id'));
        }

        return ApiResponse::success($query->orderByDesc('event_date')->limit(100)->get());
    }

    public function attendanceCorrection(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'employee_id' => ['required', 'integer', Rule::exists('employees', 'id')->where('tenant_id', $tenantId)],
            'event_date' => ['required', 'date'],
            'check_in_time' => ['nullable', 'string', 'max:10'],
            'check_out_time' => ['nullable', 'string', 'max:10'],
            'status' => ['required', Rule::in(['present', 'late', 'absent', 'leave', 'overtime'])],
            'overtime_minutes' => ['nullable', 'integer', 'min:0'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'notes' => ['required', 'string', 'max:255'],
        ]);

        $employee = Employee::findOrFail($data['employee_id']);
        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, $employee->branch_id, $employee->department_id)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Karyawan tidak ditemukan dalam scope Anda.', 404);
        }

        if (!empty($data['idempotency_key'])) {
            $existing = AttendanceEvent::where('tenant_id', $tenantId)
                ->where('idempotency_key', $data['idempotency_key'])
                ->first();
            if ($existing) {
                return ApiResponse::success($existing, ['idempotent_replay' => true]);
            }
        }

        $event = AttendanceEvent::create([
            'tenant_id' => $tenantId,
            'employee_id' => $employee->id,
            'branch_id' => $employee->branch_id,
            'event_date' => $data['event_date'],
            'check_in_time' => $data['check_in_time'] ?? '08:00',
            'check_out_time' => $data['check_out_time'] ?? '17:00',
            'status' => $data['status'],
            'overtime_minutes' => $data['overtime_minutes'] ?? 0,
            'source' => 'manual_correction',
            'idempotency_key' => $data['idempotency_key'] ?? null,
            'notes' => $data['notes'],
        ]);

        $this->audit->log($tenantId, $user->id, 'attendance.corrected', 'attendance_event', $event->id, null, $event->toArray(), $data['notes']);

        return ApiResponse::success($event, [], 201);
    }

    public function leaveIndex(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $query = LeaveRequest::query()->with(['employee:id,employee_number,full_name', 'leaveType:id,code,name', 'branch:id,name']);
        $this->scope->applyScope($query, $request->user(), $tenantId, '', 'branch_id', 'department_id', null);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $leaveTypes = LeaveType::where('tenant_id', $tenantId)->get();

        return ApiResponse::success([
            'requests' => $query->orderByDesc('id')->get(),
            'leave_types' => $leaveTypes,
        ]);
    }

    public function leaveStore(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'employee_id' => ['required', 'integer', Rule::exists('employees', 'id')->where('tenant_id', $tenantId)],
            'leave_type_id' => ['required', 'integer', Rule::exists('leave_types', 'id')->where('tenant_id', $tenantId)],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'days_count' => ['required', 'numeric', 'min:0.5'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $employee = Employee::findOrFail($data['employee_id']);
        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, $employee->branch_id, $employee->department_id, $employee->user_id)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Karyawan tidak ditemukan dalam scope Anda.', 404);
        }

        $leaveType = LeaveType::findOrFail($data['leave_type_id']);
        $balance = LeaveBalance::firstOrCreate(
            ['tenant_id' => $tenantId, 'employee_id' => $employee->id, 'leave_type_id' => $leaveType->id, 'year' => now()->year],
            ['entitled_days' => $leaveType->annual_quota, 'used_days' => 0]
        );

        $remaining = (float) $balance->entitled_days - (float) $balance->used_days;
        if (!$leaveType->allow_negative && (float) $data['days_count'] > $remaining) {
            return ApiResponse::error('VALIDATION_FAILED', "Saldo cuti tidak mencukupi (sisa {$remaining} hari).", 422);
        }

        $leaveRequest = LeaveRequest::create([
            'tenant_id' => $tenantId,
            'employee_id' => $employee->id,
            'branch_id' => $employee->branch_id,
            'department_id' => $employee->department_id,
            'leave_type_id' => $leaveType->id,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'days_count' => $data['days_count'],
            'reason' => $data['reason'],
            'status' => 'submitted',
        ]);

        $this->audit->log($tenantId, $user->id, 'leave.submitted', 'leave_request', $leaveRequest->id, null, $leaveRequest->toArray());

        return ApiResponse::success($leaveRequest->load(['employee:id,full_name', 'leaveType:id,name', 'branch:id,name']), [], 201);
    }

    public function leaveReview(Request $request, int $id)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $leaveRequest = LeaveRequest::with('employee')->find($id);
        if (!$leaveRequest || Gate::denies('approve', $leaveRequest)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Pengajuan cuti tidak ditemukan atau Anda tidak berwenang menyetujui.', 404);
        }

        if (!in_array($leaveRequest->status, ['submitted', 'under_review'], true)) {
            return ApiResponse::error('INVALID_STATE_TRANSITION', 'Pengajuan cuti sudah diproses sebelumnya.', 409);
        }

        $data = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'rejected'])],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $before = $leaveRequest->toArray();

        DB::transaction(function () use ($leaveRequest, $data, $user, $tenantId, $before) {
            $leaveRequest->update([
                'status' => $data['decision'],
                'reviewed_by_user_id' => $user->id,
                'reviewed_at' => now(),
                'review_note' => $data['note'] ?? null,
            ]);

            if ($data['decision'] === 'approved') {
                $balance = LeaveBalance::firstOrCreate(
                    [
                        'tenant_id' => $tenantId,
                        'employee_id' => $leaveRequest->employee_id,
                        'leave_type_id' => $leaveRequest->leave_type_id,
                        'year' => $leaveRequest->start_date->year,
                    ],
                    ['entitled_days' => 12, 'used_days' => 0]
                );
                $balance->increment('used_days', (float) $leaveRequest->days_count);
            }

            $this->audit->log(
                $tenantId,
                $user->id,
                'leave.'.$data['decision'],
                'leave_request',
                $leaveRequest->id,
                $before,
                $leaveRequest->toArray(),
                $data['note'] ?? null
            );
        });

        return ApiResponse::success($leaveRequest->fresh(['employee:id,full_name', 'leaveType:id,name', 'branch:id,name']));
    }

    public function shiftsIndex(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $query = ShiftAssignment::query()->with(['employee:id,employee_number,full_name,work_pattern']);
        $this->scope->applyScope($query, $request->user(), $tenantId, '', 'branch_id', null, null);

        if ($request->filled('branch_id')) {
            $query->where('branch_id', (int) $request->input('branch_id'));
        }

        return ApiResponse::success($query->orderBy('shift_date')->orderBy('employee_id')->get());
    }

    public function shiftsGenerate(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'shift_date' => ['required', 'date'],
        ]);

        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, (int) $data['branch_id'])) {
            return ApiResponse::error('FORBIDDEN', 'Cabang berada di luar scope akses Anda.', 403);
        }

        $employees = Employee::where('tenant_id', $tenantId)
            ->where('branch_id', (int) $data['branch_id'])
            ->where('status', 'active')
            ->get();

        $created = [];
        foreach ($employees as $idx => $emp) {
            $shiftCode = $emp->work_pattern === 'fixed' ? 'Kantor' : ($idx % 2 === 0 ? 'Pagi' : 'Siang');
            $times = match ($shiftCode) {
                'Pagi' => ['06:00', '14:00'],
                'Siang' => ['14:00', '22:00'],
                default => ['08:00', '17:00'],
            };

            $created[] = ShiftAssignment::create([
                'tenant_id' => $tenantId,
                'employee_id' => $emp->id,
                'branch_id' => $emp->branch_id,
                'shift_date' => $data['shift_date'],
                'shift_code' => $shiftCode,
                'start_time' => $times[0],
                'end_time' => $times[1],
                'status' => 'draft',
                'version' => 1,
            ]);
        }

        $this->audit->log($tenantId, $user->id, 'schedule.draft_generated', 'shift_assignment', $data['branch_id'], null, ['count' => count($created), 'shift_date' => $data['shift_date']]);

        return ApiResponse::success([
            'draft_count' => count($created),
            'assignments' => $created,
            'note' => 'Draft rekomendasi shift dibuat; memerlukan publikasi sebelum berlaku.',
        ], [], 201);
    }

    public function publishShifts(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();
        $data = $request->validate([
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
        ]);

        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, (int) $data['branch_id'])) {
            return ApiResponse::error('FORBIDDEN', 'Cabang berada di luar scope akses Anda.', 403);
        }

        $count = ShiftAssignment::where('tenant_id', $tenantId)
            ->where('branch_id', (int) $data['branch_id'])
            ->where('status', 'draft')
            ->update(['status' => 'published', 'version' => DB::raw('version + 1')]);

        $this->audit->log($tenantId, $user->id, 'schedule.published', 'shift_assignment', $data['branch_id'], null, ['published_count' => $count]);

        return ApiResponse::success(['published_count' => $count]);
    }
}
