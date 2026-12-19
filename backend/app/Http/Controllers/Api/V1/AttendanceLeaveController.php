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
use Illuminate\Support\Carbon;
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
        $query = AttendanceEvent::query()->with(['employee:id,employee_number,full_name,department_id', 'branch:id,name']);
        $this->scope->applyReadContextScope($query, $request->user(), $this->tenantContext, '', 'branch_id', null, null);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('branch_id')) {
            $query->where('branch_id', (int) $request->input('branch_id'));
        }
        if ($request->filled('month') && preg_match('/^\d{4}-\d{2}$/', (string) $request->input('month'))) {
            $monthStart = Carbon::parse($request->input('month').'-01')->startOfMonth()->toDateString();
            $monthEnd = Carbon::parse($request->input('month').'-01')->endOfMonth()->toDateString();
            $query->whereDate('event_date', '>=', $monthStart)->whereDate('event_date', '<=', $monthEnd);
        }

        return ApiResponse::success($query->orderByDesc('event_date')->limit(80)->get());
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
        $query = LeaveRequest::query()->with(['employee:id,employee_number,full_name', 'leaveType:id,code,name', 'branch:id,name']);
        $this->scope->applyReadContextScope($query, $request->user(), $this->tenantContext, '', 'branch_id', 'department_id', null);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $leaveTypes = $this->scope->applyTenantOrAllFilter(LeaveType::query(), $this->tenantContext)->get();

        return ApiResponse::success([
            'requests' => $query->orderByDesc('id')->limit(100)->get(),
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
        $user = $request->user();
        $allTenants = $this->tenantContext->isAllTenantsScope();
        $startDate = $request->input('start_date', '2026-12-14');
        $endDate = $request->input('end_date', '2026-12-20');

        $empQuery = Employee::query()->with('branch:id,name');
        $this->scope->applyReadContextScope($empQuery, $user, $this->tenantContext);

        if ($request->filled('branch_id')) {
            $empQuery->where('branch_id', (int) $request->input('branch_id'));
        }
        if ($request->filled('work_pattern')) {
            $empQuery->where('work_pattern', $request->input('work_pattern'));
        }
        if ($search = trim((string) $request->input('search', ''))) {
            $term = '%'.strtolower($search).'%';
            $empQuery->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(full_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(employee_number) LIKE ?', [$term]);
            });
        }

        $perPage = min((int) $request->input('per_page', 15), 50);
        $paginator = $empQuery->orderByDesc('id')->paginate($perPage);
        $employees = collect($paginator->items());
        $empIds = $employees->pluck('id')->all();

        $shifts = empty($empIds)
            ? collect()
            : $this->scope->applyTenantOrAllFilter(
                ShiftAssignment::query()->with(['employee:id,employee_number,full_name,work_pattern']),
                $this->tenantContext
            )
                ->whereIn('employee_id', $empIds)
                ->whereDate('shift_date', '>=', $startDate)
                ->whereDate('shift_date', '<=', $endDate)
                ->orderBy('shift_date')
                ->orderBy('employee_id')
                ->get();

        $approvedLeaves = empty($empIds)
            ? collect()
            : $this->scope->applyTenantOrAllFilter(LeaveRequest::query(), $this->tenantContext)
                ->whereIn('employee_id', $empIds)
                ->where('status', 'approved')
                ->whereDate('start_date', '<=', $endDate)
                ->whereDate('end_date', '>=', $startDate)
                ->get(['id', 'employee_id', 'start_date', 'end_date', 'leave_type_id', 'reason']);

        $leaveTypes = $this->scope->applyTenantOrAllFilter(LeaveType::query(), $this->tenantContext)
            ->orderBy('id')
            ->get(['id', 'code', 'name', 'annual_quota', 'allow_negative']);

        $tenantCodes = $allTenants ? \App\Models\Tenant::where('status', 'active')->pluck('code', 'id') : collect();

        return ApiResponse::success([
            'employees' => $employees->map(function (Employee $e) use ($allTenants, $tenantCodes) {
                $branchName = $e->branch?->name;
                if ($allTenants && $branchName) {
                    $branchName = '['.($tenantCodes[$e->tenant_id] ?? "PT{$e->tenant_id}").'] '.$branchName;
                }

                return [
                    'id' => $e->id,
                    'employee_number' => $e->employee_number,
                    'full_name' => $e->full_name,
                    'work_pattern' => $e->work_pattern,
                    'branch_name' => $branchName,
                ];
            })->values(),
            'shifts' => $shifts,
            'approved_leaves' => $approvedLeaves,
            'leave_types' => $leaveTypes,
        ], [
            'page' => $paginator->currentPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'start_date' => $startDate,
            'end_date' => $endDate,
        ]);
    }

    public function shiftsGenerate(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'start_date' => ['required_without:shift_date', 'nullable', 'date'],
            'shift_date' => ['required_without:start_date', 'nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'shift_code' => ['nullable', 'string', 'max:32'],
            'start_time' => ['nullable', 'regex:/^([01]\d|2[0-3]):00$/'],
            'end_time' => ['nullable', 'required_with:start_time', 'regex:/^([01]\d|2[0-3]):00$/'],
            'status' => ['nullable', Rule::in(['draft', 'published'])],
            'skip_weekends' => ['nullable', 'boolean'],
        ]);

        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, (int) $data['branch_id'])) {
            return ApiResponse::error('FORBIDDEN', 'Cabang berada di luar scope akses Anda.', 403);
        }

        $start = Carbon::parse((string) ($data['start_date'] ?? $data['shift_date']))->startOfDay();
        $end = Carbon::parse((string) ($data['end_date'] ?? $start->toDateString()))->startOfDay();
        if ($end->lt($start) || $start->diffInDays($end) > 31) {
            return ApiResponse::error('VALIDATION_ERROR', 'Rentang tanggal harus antara 1 hingga 31 hari.', 422);
        }

        $startDate = $start->toDateString();
        $endDate = $end->toDateString();
        $branchId = (int) $data['branch_id'];

        $employees = Employee::where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'active')
            ->get();

        $empIds = $employees->pluck('id')->all();
        $existingShifts = ShiftAssignment::where('tenant_id', $tenantId)
            ->whereIn('employee_id', $empIds ?: [-1])
            ->whereDate('shift_date', '>=', $startDate)
            ->whereDate('shift_date', '<=', $endDate)
            ->get()
            ->keyBy(fn (ShiftAssignment $s) => $s->employee_id.':'.$s->shift_date->format('Y-m-d'));

        $approvedLeaves = LeaveRequest::where('tenant_id', $tenantId)
            ->whereIn('employee_id', $empIds ?: [-1])
            ->where('status', 'approved')
            ->whereDate('start_date', '<=', $endDate)
            ->whereDate('end_date', '>=', $startDate)
            ->get(['employee_id', 'start_date', 'end_date'])
            ->groupBy('employee_id');

        $dates = [];
        for ($d = $start->copy(); $d->lte($end); $d->addDay()) {
            $dates[] = $d->copy();
        }

        $targetStatus = $data['status'] ?? 'draft';
        $skipWeekendsParam = array_key_exists('skip_weekends', $data) && $data['skip_weekends'] !== null
            ? (bool) $data['skip_weekends']
            : null;

        $affected = DB::transaction(function () use ($employees, $dates, $existingShifts, $approvedLeaves, $data, $tenantId, $targetStatus, $skipWeekendsParam) {
            $count = 0;
            foreach ($dates as $day) {
                $dateStr = $day->toDateString();
                $isWeekend = $day->isWeekend();

                foreach ($employees as $idx => $emp) {
                    if ($isWeekend && ($skipWeekendsParam === true || ($skipWeekendsParam === null && $emp->work_pattern === 'fixed'))) {
                        continue;
                    }

                    $onLeave = ($approvedLeaves->get($emp->id) ?? collect())->contains(function ($lv) use ($dateStr) {
                        $s = substr((string) $lv->start_date, 0, 10);
                        $e = substr((string) $lv->end_date, 0, 10);
                        return $dateStr >= $s && $dateStr <= $e;
                    });
                    if ($onLeave) {
                        continue;
                    }

                    $nonOfficePool = ['SHF-MORN', 'SHF-AFT', 'SHF-NIGHT'];
                    $defaultCode = $emp->work_pattern === 'fixed'
                        ? 'SHF-DAY'
                        : $nonOfficePool[($idx + intdiv($day->dayOfYear - 1, 7)) % 3];
                    $shiftCode = !empty($data['shift_code']) ? $data['shift_code'] : $defaultCode;

                    if (!empty($data['start_time']) && !empty($data['end_time'])) {
                        $times = [$data['start_time'], $data['end_time']];
                    } else {
                        $times = match ($shiftCode) {
                            'SHF-MORN', 'Pagi' => ['07:00', '15:00'],
                            'SHF-AFT', 'Siang' => ['14:00', '22:00'],
                            'SHF-NIGHT', 'Malam' => ['22:00', '06:00'],
                            'SHF-FLEX' => ['08:00', '16:00'],
                            'SHF-PART' => ['10:00', '16:00'],
                            default => ['09:00', '17:00'],
                        };
                    }

                    $existing = $existingShifts->get($emp->id.':'.$dateStr);
                    if ($existing) {
                        $existing->update([
                            'shift_code' => $shiftCode,
                            'start_time' => $times[0],
                            'end_time' => $times[1],
                            'status' => $targetStatus,
                            'version' => $existing->version + 1,
                        ]);
                    } else {
                        ShiftAssignment::create([
                            'tenant_id' => $tenantId,
                            'employee_id' => $emp->id,
                            'branch_id' => $emp->branch_id,
                            'shift_date' => $dateStr,
                            'shift_code' => $shiftCode,
                            'start_time' => $times[0],
                            'end_time' => $times[1],
                            'status' => $targetStatus,
                            'version' => 1,
                        ]);
                    }
                    $count++;
                }
            }
            return $count;
        });

        $this->audit->log($tenantId, $user->id, 'schedule.draft_generated', 'shift_assignment', $branchId, null, [
            'count' => $affected,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => $targetStatus,
        ]);

        return ApiResponse::success([
            'draft_count' => $affected,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => $targetStatus,
            'note' => $targetStatus === 'published'
                ? 'Jadwal dibuat dengan status published.'
                : 'Draft rekomendasi shift dibuat; memerlukan publikasi sebelum berlaku.',
        ], [], 201);
    }

    public function shiftsUpsert(Request $request)
    {
        $tenantId = $this->tenantContext->id();
        $user = $request->user();

        $data = $request->validate([
            'employee_id' => ['required', 'integer', Rule::exists('employees', 'id')->where('tenant_id', $tenantId)],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'action' => ['required', Rule::in(['set', 'off', 'leave', 'cancel_leave'])],
            'shift_code' => ['required_if:action,set', 'nullable', 'string', 'max:32'],
            'start_time' => ['required_if:action,set', 'nullable', 'regex:/^([01]\d|2[0-3]):00$/'],
            'end_time' => ['required_if:action,set', 'nullable', 'regex:/^([01]\d|2[0-3]):00$/'],
            'status' => ['nullable', Rule::in(['draft', 'published'])],
            'skip_weekends' => ['nullable', 'boolean'],
            'leave_type_id' => ['required_if:action,leave', 'nullable', 'integer', Rule::exists('leave_types', 'id')->where('tenant_id', $tenantId)],
            'leave_status' => ['nullable', Rule::in(['approved', 'submitted'])],
            'reason' => ['nullable', 'string', 'max:255'],
            'leave_request_id' => ['required_if:action,cancel_leave', 'nullable', 'integer'],
        ]);

        $employee = Employee::where('tenant_id', $tenantId)->findOrFail((int) $data['employee_id']);
        if (!$this->scope->canAccessRecord($user, $tenantId, $tenantId, $employee->branch_id, $employee->department_id, $employee->id)) {
            return ApiResponse::error('FORBIDDEN', 'Karyawan berada di luar scope akses Anda.', 403);
        }

        $start = Carbon::parse($data['start_date'])->startOfDay();
        $end = Carbon::parse($data['end_date'] ?? $data['start_date'])->startOfDay();
        if ($start->diffInDays($end) > 31) {
            return ApiResponse::error('VALIDATION_ERROR', 'Rentang tanggal maksimal 31 hari.', 422);
        }

        $startDate = $start->toDateString();
        $endDate = $end->toDateString();
        $skipWeekends = (bool) ($data['skip_weekends'] ?? false);

        if ($data['action'] === 'cancel_leave') {
            $leave = LeaveRequest::where('tenant_id', $tenantId)
                ->where('employee_id', $employee->id)
                ->findOrFail((int) $data['leave_request_id']);

            DB::transaction(function () use ($tenantId, $leave, $user) {
                if ($leave->status === 'approved') {
                    $bal = LeaveBalance::where('tenant_id', $tenantId)
                        ->where('employee_id', $leave->employee_id)
                        ->where('leave_type_id', $leave->leave_type_id)
                        ->where('year', $leave->start_date->year)
                        ->first();
                    if ($bal) {
                        $bal->update(['used_days' => max(0, (float) $bal->used_days - (float) $leave->days_count)]);
                    }
                }
                $leave->update([
                    'status' => 'cancelled',
                    'reviewed_by_user_id' => $user->id,
                    'reviewed_at' => now(),
                    'review_note' => 'Dibatalkan melalui Kalender Shift',
                ]);
            });

            $this->audit->log($tenantId, $user->id, 'schedule.leave_cancelled', 'leave_request', $leave->id, null, [
                'employee_id' => $employee->id,
            ]);

            return ApiResponse::success([
                'employee_id' => $employee->id,
                'action' => 'cancel_leave',
                'start_date' => $leave->start_date->toDateString(),
                'end_date' => $leave->end_date->toDateString(),
                'affected_days' => (int) $leave->days_count,
            ]);
        }

        if ($data['action'] === 'leave') {
            $daysCount = max(1, $start->diffInDays($end) + 1);
            $leaveType = LeaveType::where('tenant_id', $tenantId)->findOrFail((int) $data['leave_type_id']);
            $leaveStatus = $data['leave_status'] ?? 'approved';
            $reason = trim((string) ($data['reason'] ?? '')) ?: 'Penjadwalan cuti melalui Kalender Shift';

            $balance = LeaveBalance::firstOrCreate(
                ['tenant_id' => $tenantId, 'employee_id' => $employee->id, 'leave_type_id' => $leaveType->id, 'year' => $start->year],
                ['entitled_days' => $leaveType->annual_quota, 'used_days' => 0]
            );
            $remaining = (float) $balance->entitled_days - (float) $balance->used_days;
            if (!$leaveType->allow_negative && $daysCount > $remaining) {
                return ApiResponse::error('VALIDATION_ERROR', "Saldo {$leaveType->name} tidak mencukupi (sisa {$remaining} hari).", 422);
            }

            $leaveRequest = DB::transaction(function () use ($tenantId, $employee, $leaveType, $startDate, $endDate, $daysCount, $reason, $leaveStatus, $user, $balance) {
                $lr = LeaveRequest::create([
                    'tenant_id' => $tenantId,
                    'employee_id' => $employee->id,
                    'branch_id' => $employee->branch_id,
                    'department_id' => $employee->department_id,
                    'leave_type_id' => $leaveType->id,
                    'start_date' => $startDate,
                    'end_date' => $endDate,
                    'days_count' => $daysCount,
                    'reason' => $reason,
                    'status' => $leaveStatus,
                    'reviewed_by_user_id' => $leaveStatus === 'approved' ? $user->id : null,
                    'reviewed_at' => $leaveStatus === 'approved' ? now() : null,
                    'review_note' => $leaveStatus === 'approved' ? 'Disetujui melalui Kalender Shift' : null,
                ]);

                if ($leaveStatus === 'approved') {
                    $balance->increment('used_days', $daysCount);
                    ShiftAssignment::where('tenant_id', $tenantId)
                        ->where('employee_id', $employee->id)
                        ->whereDate('shift_date', '>=', $startDate)
                        ->whereDate('shift_date', '<=', $endDate)
                        ->delete();
                }

                return $lr;
            });

            $this->audit->log($tenantId, $user->id, 'schedule.leave_set', 'leave_request', $leaveRequest->id, null, [
                'employee_id' => $employee->id,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'status' => $leaveStatus,
            ]);

            return ApiResponse::success([
                'employee_id' => $employee->id,
                'action' => 'leave',
                'leave_request_id' => $leaveRequest->id,
                'leave_status' => $leaveStatus,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'affected_days' => $daysCount,
            ]);
        }

        $status = $data['status'] ?? ($data['action'] === 'off' ? 'published' : 'draft');

        $affected = DB::transaction(function () use ($tenantId, $employee, $start, $end, $data, $skipWeekends, $status) {
            $count = 0;
            for ($d = $start->copy(); $d->lte($end); $d->addDay()) {
                if ($skipWeekends && $d->isWeekend()) {
                    continue;
                }
                $dateStr = $d->toDateString();
                $existing = ShiftAssignment::where('tenant_id', $tenantId)
                    ->where('employee_id', $employee->id)
                    ->whereDate('shift_date', $dateStr)
                    ->get();

                $shiftCode = $data['action'] === 'off' ? 'LIBUR' : $data['shift_code'];
                $startTime = $data['action'] === 'off' ? '00:00' : $data['start_time'];
                $endTime = $data['action'] === 'off' ? '00:00' : $data['end_time'];

                $first = $existing->first();
                if ($first) {
                    $first->update([
                        'shift_code' => $shiftCode,
                        'start_time' => $startTime,
                        'end_time' => $endTime,
                        'status' => $status,
                        'version' => $first->version + 1,
                    ]);
                    // Clean up any duplicate rows on the same employee + date
                    foreach ($existing->slice(1) as $dup) {
                        $dup->delete();
                    }
                } else {
                    ShiftAssignment::create([
                        'tenant_id' => $tenantId,
                        'employee_id' => $employee->id,
                        'branch_id' => $employee->branch_id,
                        'shift_date' => $dateStr,
                        'shift_code' => $shiftCode,
                        'start_time' => $startTime,
                        'end_time' => $endTime,
                        'status' => $status,
                        'version' => 1,
                    ]);
                }
                $count++;
            }
            return $count;
        });

        $this->audit->log($tenantId, $user->id, 'schedule.upserted', 'shift_assignment', $employee->id, null, [
            'action' => $data['action'],
            'start_date' => $startDate,
            'end_date' => $endDate,
            'affected_days' => $affected,
        ]);

        return ApiResponse::success([
            'employee_id' => $employee->id,
            'action' => $data['action'],
            'start_date' => $startDate,
            'end_date' => $endDate,
            'affected_days' => $affected,
        ]);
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
