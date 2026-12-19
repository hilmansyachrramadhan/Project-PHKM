<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Candidate;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAssignment;
use App\Models\Position;
use App\Models\Requisition;
use App\Models\Tenant;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use App\Support\SimpleSpreadsheet;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Throwable;

/** Manages recruitment talent candidates, sequential IDs, CV upload/preview/replace/delete (<=5MB), and Excel import/export. */
class CandidateController extends Controller
{
    private const MAX_CV_BYTES = 5242880; // 5 MB

    private const RECRUITMENT_STAGES = [
        'Register',
        'HR Interview',
        'Technical Test',
        'User Interview',
        'Approval',
        'Hired',
        'Rejected',
    ];

    private const LEGACY_STATUSES = ['Registered', 'Active', 'interview'];

    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private AuditLogger $audit,
    ) {}

    /** Lists candidates paginated up to 10 rows per page, masking registrar columns for non-admin roles. */
    public function index(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 10), 1), 10);
        $canSeeRegistrar = $this->canViewRegistrarAudit();

        $query = $this->scopedCandidateQuery($request)
            ->with([
                'tenant:id,code,name',
                'branch:id,name,code',
                'requisition:id,position_title,branch_id,department_id,headcount_needed,status',
                'hiredEmployee:id,employee_number,full_name',
            ])
            ->select([
                'id', 'tenant_id', 'branch_id', 'requisition_id', 'hired_employee_id', 'candidate_code', 'full_name', 'email',
                'phone', 'position_of_interest', 'education', 'experience',
                'source', 'cv_filename', 'cv_mime', 'hr_notes',
                'registered_by', 'registered_at', 'status', 'created_at',
            ])
            ->selectRaw("CASE WHEN cv_content IS NOT NULL AND cv_content <> '' THEN 1 ELSE 0 END as has_cv_file");

        if ($status = trim((string) $request->input('status', ''))) {
            $query->whereRaw('LOWER(status) = ?', [strtolower($status)]);
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $term = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(candidate_code) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(full_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(position_of_interest, \'\')) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$term]);
            });
        }

        $paginator = $query->orderByDesc('id')->paginate($perPage);
        $items = array_map(
            fn (Candidate $c) => $this->maskRegistrarIfNeeded($c, $canSeeRegistrar),
            $paginator->items()
        );

        return ApiResponse::success($items, [
            'page' => $paginator->currentPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'last_page' => $paginator->lastPage(),
            'next_candidate_code' => $this->generateCandidateCode((int) $this->tenantContext->id()),
            'can_view_registrar' => $canSeeRegistrar,
        ]);
    }

    /** Creates one candidate talent record with sequential Candidate ID and auto-captured registrar from active user. */
    public function store(Request $request)
    {
        $tenantId = (int) $this->tenantContext->id();
        $data = $request->validate([
            'requisition_id' => ['nullable', 'integer', Rule::exists('requisitions', 'id')->where('tenant_id', $tenantId)],
            'full_name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:180'],
            'phone' => ['required', 'string', 'max:64'],
            'position_of_interest' => ['nullable', 'string', 'max:180'],
            'education' => ['required', 'string', 'max:120'],
            'experience' => ['required', 'string', 'max:500'],
            'source' => ['nullable', 'string', 'max:120'],
            'cv_file' => ['nullable', 'file', 'mimes:pdf', 'max:5120'],
            'hr_notes' => ['required', 'string', 'max:2000'],
        ]);

        $req = !empty($data['requisition_id']) ? Requisition::where('tenant_id', $tenantId)->find($data['requisition_id']) : null;
        if ($req && !$this->scope->canAccessRecord($request->user(), $tenantId, $tenantId, (int) $req->branch_id, (int) $req->department_id)) {
            return ApiResponse::error('FORBIDDEN', 'Requisition berada di luar scope cabang Anda.', 403);
        }
        $positionTitle = $this->nullableTrim($data['position_of_interest'] ?? null) ?? $req?->position_title;
        if ($positionTitle === null) {
            return ApiResponse::error('VALIDATION_ERROR', 'Position of Interest wajib diisi.', 422);
        }
        if ($contentError = $this->validateCandidatePayload([
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'phone' => $data['phone'],
            'position_of_interest' => $positionTitle,
            'education' => $data['education'],
            'experience' => $data['experience'],
            'hr_notes' => $data['hr_notes'],
            'source' => $data['source'] ?? null,
        ])) {
            return ApiResponse::error('UNSAFE_OR_INVALID_INPUT', $contentError, 422);
        }
        if (!$req) {
            $req = $this->findScopedRequisition($request->user(), $tenantId, $positionTitle);
        }
        $scopedLoc = $this->resolveScopedBranchAndDepartment($request->user(), $tenantId);
        $branchId = $req?->branch_id
            ?? $scopedLoc['branch_id']
            ?? Branch::where('tenant_id', $tenantId)->orderBy('id')->value('id');

        $cvFilename = null;
        $cvMime = null;
        $cvContent = null;

        if ($request->hasFile('cv_file')) {
            $file = $request->file('cv_file');
            $rawBytes = file_get_contents($file->getRealPath());
            if ($rawBytes === false || ($pdfError = $this->validatePdfBinary($rawBytes)) !== null) {
                return ApiResponse::error('INVALID_CV_PDF', $pdfError ?? 'File CV PDF tidak valid.', 422);
            }
            $cvFilename = $file->getClientOriginalName();
            $cvMime = 'application/pdf';
            $cvContent = base64_encode($rawBytes);
        }

        $candidate = Candidate::create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'requisition_id' => $req?->id,
            'candidate_code' => $this->generateCandidateCode($tenantId),
            'full_name' => trim($data['full_name']),
            'email' => trim($data['email']),
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'position_of_interest' => $positionTitle,
            'education' => trim($data['education']),
            'experience' => $this->nullableTrim($data['experience'] ?? null),
            'source' => $this->nullableTrim($data['source'] ?? null),
            'cv_filename' => $cvFilename,
            'cv_mime' => $cvMime,
            'cv_content' => $cvContent,
            'hr_notes' => $this->nullableTrim($data['hr_notes'] ?? null),
            'registered_by' => $request->user()->name,
            'registered_at' => now(),
            'status' => 'Register',
        ]);

        if ($req) {
            $this->syncRequisitionMetrics($req->id);
        }

        $this->audit->log($tenantId, $request->user()->id, 'candidate.created', 'candidate', $candidate->id, null, [
            'candidate_code' => $candidate->candidate_code,
            'full_name' => $candidate->full_name,
            'requisition_id' => $candidate->requisition_id,
            'status' => $candidate->status,
        ]);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded(
                $candidate->load(['tenant:id,code,name', 'branch:id,name,code', 'requisition:id,position_title,branch_id,department_id,headcount_needed,status', 'hiredEmployee:id,employee_number,full_name']),
                $this->canViewRegistrarAudit()
            ),
            [],
            201
        );
    }

    /** Updates candidate profile fields while keeping Candidate ID and original registrar metadata immutable. */
    public function update(Request $request, int $id)
    {
        $candidate = $this->scopedCandidateQuery($request)->whereKey($id)->first();

        if (!$candidate) {
            return ApiResponse::error('CANDIDATE_NOT_FOUND', 'Data kandidat tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'requisition_id' => ['nullable', 'integer', Rule::exists('requisitions', 'id')->where('tenant_id', $candidate->tenant_id)],
            'full_name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:180'],
            'phone' => ['required', 'string', 'max:64'],
            'position_of_interest' => ['nullable', 'string', 'max:180'],
            'education' => ['required', 'string', 'max:120'],
            'experience' => ['required', 'string', 'max:500'],
            'source' => ['nullable', 'string', 'max:120'],
            'hr_notes' => ['required', 'string', 'max:2000'],
            'status' => ['required', Rule::in(array_merge(self::RECRUITMENT_STAGES, self::LEGACY_STATUSES))],
        ]);

        $prevReqId = $candidate->requisition_id;
        $newReq = array_key_exists('requisition_id', $data) && !empty($data['requisition_id'])
            ? Requisition::where('tenant_id', $candidate->tenant_id)->find($data['requisition_id'])
            : null;
        if ($newReq && !$this->scope->canAccessRecord($request->user(), $candidate->tenant_id, $candidate->tenant_id, (int) $newReq->branch_id, (int) $newReq->department_id)) {
            return ApiResponse::error('FORBIDDEN', 'Requisition berada di luar scope cabang Anda.', 403);
        }
        $positionTitle = $this->nullableTrim($data['position_of_interest'] ?? null) ?? $newReq?->position_title;
        if ($positionTitle === null) {
            return ApiResponse::error('VALIDATION_ERROR', 'Position of Interest wajib diisi.', 422);
        }
        if ($contentError = $this->validateCandidatePayload([
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'phone' => $data['phone'],
            'position_of_interest' => $positionTitle,
            'education' => $data['education'],
            'experience' => $data['experience'],
            'hr_notes' => $data['hr_notes'],
            'source' => $data['source'] ?? null,
        ])) {
            return ApiResponse::error('UNSAFE_OR_INVALID_INPUT', $contentError, 422);
        }

        $before = $candidate->only(['requisition_id', 'full_name', 'email', 'phone', 'position_of_interest', 'education', 'experience', 'status']);
        DB::transaction(function () use ($candidate, $data, $newReq, $positionTitle, $request) {
            $candidate->update([
                'branch_id' => $newReq ? $newReq->branch_id : $candidate->branch_id,
                'requisition_id' => array_key_exists('requisition_id', $data) ? $newReq?->id : $candidate->requisition_id,
                'full_name' => trim($data['full_name']),
                'email' => trim($data['email']),
                'phone' => $this->nullableTrim($data['phone'] ?? null),
                'position_of_interest' => $positionTitle,
                'education' => trim($data['education']),
                'experience' => $this->nullableTrim($data['experience'] ?? null),
                'source' => $this->nullableTrim($data['source'] ?? null),
                'hr_notes' => $this->nullableTrim($data['hr_notes'] ?? null),
                'status' => $data['status'],
            ]);

            if ($data['status'] === 'Hired') {
                $this->hireCandidateAsEmployee($candidate, $request->user());
            }
        });

        if ($prevReqId && $prevReqId !== $candidate->requisition_id) {
            $this->syncRequisitionMetrics($prevReqId);
        }
        if ($candidate->requisition_id) {
            $this->syncRequisitionMetrics($candidate->requisition_id);
        }

        $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.updated', 'candidate', $candidate->id, $before, [
            'candidate_code' => $candidate->candidate_code,
            'full_name' => $candidate->full_name,
            'status' => $candidate->status,
            'hired_employee_id' => $candidate->hired_employee_id,
        ]);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded(
                $candidate->fresh()->load(['tenant:id,code,name', 'requisition:id,position_title,branch_id,department_id,headcount_needed,status', 'hiredEmployee:id,employee_number,full_name']),
                $this->canViewRegistrarAudit()
            )
        );
    }

    /** Advances a candidate along the 6-stage recruitment pipeline (Register -> HR Interview -> Technical Test -> User Interview -> Approval -> Hired/Rejected). */
    public function advanceStage(Request $request, int $id)
    {
        $candidate = $this->scopedCandidateQuery($request)->whereKey($id)->first();

        if (!$candidate) {
            return ApiResponse::error('CANDIDATE_NOT_FOUND', 'Data kandidat tidak ditemukan.', 404);
        }

        if (in_array($candidate->status, ['Hired', 'Rejected'], true)) {
            return ApiResponse::error('FINAL_STAGE_LOCKED', "Kandidat sudah berstatus final ({$candidate->status}).", 422);
        }

        $data = $request->validate([
            'status' => ['nullable', Rule::in(['HR Interview', 'Technical Test', 'User Interview', 'Approval', 'Hired', 'Rejected'])],
            'hr_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $normalizedCurrent = match ($candidate->status) {
            'Registered', 'Active' => 'Register',
            'interview' => 'HR Interview',
            default => $candidate->status,
        };

        $nextMap = [
            'Register' => 'HR Interview',
            'HR Interview' => 'Technical Test',
            'Technical Test' => 'User Interview',
            'User Interview' => 'Approval',
            'Approval' => 'Hired',
        ];

        $targetStatus = $data['status'] ?? ($nextMap[$normalizedCurrent] ?? 'HR Interview');
        $before = ['status' => $candidate->status, 'hr_notes' => $candidate->hr_notes];

        $updates = ['status' => $targetStatus];
        if (array_key_exists('hr_notes', $data) && trim((string) $data['hr_notes']) !== '') {
            $updates['hr_notes'] = trim((string) $data['hr_notes']);
        }

        DB::transaction(function () use ($candidate, $updates, $targetStatus, $request) {
            $candidate->update($updates);
            if ($targetStatus === 'Hired') {
                $this->hireCandidateAsEmployee($candidate, $request->user());
            }
        });

        if ($candidate->requisition_id) {
            $this->syncRequisitionMetrics($candidate->requisition_id);
        }

        $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.stage_updated', 'candidate', $candidate->id, $before, [
            'candidate_code' => $candidate->candidate_code,
            'status' => $candidate->status,
            'hired_employee_id' => $candidate->hired_employee_id,
        ]);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded(
                $candidate->fresh()->load(['tenant:id,code,name', 'requisition:id,position_title,branch_id,department_id,headcount_needed,status', 'hiredEmployee:id,employee_number,full_name']),
                $this->canViewRegistrarAudit()
            )
        );
    }

    /** Uploads or replaces candidate CV (max 5 MB, multipart or chunked base64 for serverless limits). */
    public function uploadCv(Request $request, int $id)
    {
        $candidate = $this->scopedCandidateQuery($request)->whereKey($id)->first();

        if (!$candidate) {
            return ApiResponse::error('CANDIDATE_NOT_FOUND', 'Data kandidat tidak ditemukan.', 404);
        }

        if ($request->hasFile('cv_file')) {
            $request->validate([
                'cv_file' => ['required', 'file', 'mimes:pdf', 'max:5120'],
            ]);
            $file = $request->file('cv_file');
            $rawBytes = file_get_contents($file->getRealPath());
            if ($rawBytes === false || ($pdfError = $this->validatePdfBinary($rawBytes)) !== null) {
                return ApiResponse::error('INVALID_CV_PDF', $pdfError ?? 'File CV PDF tidak valid.', 422);
            }

            $candidate->update([
                'cv_filename' => $file->getClientOriginalName(),
                'cv_mime' => 'application/pdf',
                'cv_content' => base64_encode($rawBytes),
            ]);

            $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.cv_updated', 'candidate', $candidate->id, null, [
                'cv_filename' => $candidate->cv_filename,
            ]);

            return ApiResponse::success(
                $this->maskRegistrarIfNeeded($candidate->load('tenant:id,code,name'), $this->canViewRegistrarAudit())
            );
        }

        $data = $request->validate([
            'chunk_data' => ['required', 'string'],
            'chunk_index' => ['required', 'integer', 'min:0'],
            'total_chunks' => ['required', 'integer', 'min:1', 'max:10'],
            'cv_filename' => ['required', 'string', 'max:255'],
            'cv_mime' => ['nullable', 'string', 'max:120'],
        ]);

        $ext = strtolower(pathinfo($data['cv_filename'], PATHINFO_EXTENSION));
        if ($ext !== 'pdf') {
            return ApiResponse::error('INVALID_CV_FORMAT', 'Upload CV hanya diperbolehkan format PDF (.pdf).', 422);
        }

        $newContent = (int) $data['chunk_index'] === 0
            ? $data['chunk_data']
            : ((string) ($candidate->cv_content ?? '')).$data['chunk_data'];

        if (strlen($newContent) > (int) ceil(self::MAX_CV_BYTES * 4 / 3) + 16) {
            return ApiResponse::error('CV_TOO_LARGE', 'Ukuran file CV melebihi batas maksimal 5 MB.', 422);
        }

        if ((int) $data['chunk_index'] >= (int) $data['total_chunks'] - 1) {
            $decoded = base64_decode($newContent, true);
            if ($decoded === false || ($pdfError = $this->validatePdfBinary($decoded)) !== null) {
                return ApiResponse::error('INVALID_CV_PDF', $pdfError ?? 'File CV PDF tidak valid.', 422);
            }
        }

        $candidate->cv_filename = basename($data['cv_filename']);
        $candidate->cv_mime = 'application/pdf';
        $candidate->cv_content = $newContent;
        $candidate->save();

        if ((int) $data['chunk_index'] >= (int) $data['total_chunks'] - 1) {
            $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.cv_updated', 'candidate', $candidate->id, null, [
                'cv_filename' => $candidate->cv_filename,
            ]);
        }

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded($candidate->load('tenant:id,code,name'), $this->canViewRegistrarAudit())
        );
    }

    /** Deletes stored CV file from a candidate record within active tenant scope. */
    public function deleteCv(Request $request, int $id)
    {
        $candidate = $this->scopedCandidateQuery($request)->whereKey($id)->first();

        if (!$candidate) {
            return ApiResponse::error('CANDIDATE_NOT_FOUND', 'Data kandidat tidak ditemukan.', 404);
        }

        $prevFile = $candidate->cv_filename;
        $candidate->update([
            'cv_filename' => null,
            'cv_mime' => null,
            'cv_content' => null,
        ]);

        $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.cv_deleted', 'candidate', $candidate->id, [
            'cv_filename' => $prevFile,
        ], []);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded($candidate->load('tenant:id,code,name'), $this->canViewRegistrarAudit())
        );
    }

    /** Downloads an Excel .xlsx import template (7 columns: no Candidate ID, CV, Source, Registered, or Status). */
    public function template()
    {
        $binary = SimpleSpreadsheet::buildXlsxBinary(SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS, [], 'Template Kandidat');

        return response($binary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="template-impor-kandidat.xlsx"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /** Imports candidates strictly from .xlsx; validates non-empty cells and blocks HTML/script/phishing content. */
    public function import(Request $request)
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:xlsx', 'max:5120'],
        ]);

        $uploadedFile = $request->file('file');
        $rawBytes = @file_get_contents($uploadedFile->getRealPath());
        if ($rawBytes === false || strlen($rawBytes) < 4 || substr($rawBytes, 0, 4) !== "PK\x03\x04") {
            return ApiResponse::error('INVALID_EXCEL_FILE', 'File harus berformat Excel (.xlsx) asli yang valid dan tidak kosong.', 422);
        }

        try {
            $parsed = SimpleSpreadsheet::parseUploadedFile($uploadedFile);
        } catch (Throwable $e) {
            return ApiResponse::error('INVALID_SPREADSHEET', $e->getMessage(), 422);
        }

        $headerMap = $this->resolveColumnMap($parsed['headers']);
        $requiredKeys = ['full_name', 'email', 'phone', 'position_of_interest', 'education', 'experience', 'hr_notes'];
        foreach ($requiredKeys as $reqKey) {
            if (!isset($headerMap[$reqKey])) {
                return ApiResponse::error(
                    'TEMPLATE_MISMATCH',
                    'Header template Excel tidak lengkap. Gunakan Template Excel (.xlsx) resmi dengan seluruh 7 kolom.',
                    422
                );
            }
        }

        if ($parsed['rows'] === []) {
            return ApiResponse::error('EMPTY_EXCEL_ROWS', 'File Excel tidak boleh kosong (minimal harus berisi 1 baris data kandidat).', 422);
        }

        $tenantId = (int) $this->tenantContext->id();
        $registrarName = $request->user()->name;
        [$prefix, $nextSeq] = $this->nextSequenceState($tenantId);
        $openReqsQuery = Requisition::where('tenant_id', $tenantId)
            ->where('status', '!=', 'closed');
        $this->scope->applyScope($openReqsQuery, $request->user(), $tenantId, '', 'branch_id', 'department_id', null);
        $openReqsByTitle = $openReqsQuery
            ->orderBy('id')
            ->get()
            ->keyBy(fn (Requisition $r) => strtolower(trim($r->position_title)));
        $defaultBranchId = $this->resolveScopedBranchAndDepartment($request->user(), $tenantId)['branch_id']
            ?? Branch::where('tenant_id', $tenantId)->orderBy('id')->value('id');
        $touchedReqIds = [];
        $toInsert = [];
        $errors = [];

        foreach ($parsed['rows'] as $entry) {
            $line = $entry['line'];
            $raw = $entry['data'];

            $rowValues = [
                'full_name' => trim((string) ($raw[$headerMap['full_name']] ?? '')),
                'email' => trim((string) ($raw[$headerMap['email']] ?? '')),
                'phone' => trim((string) ($raw[$headerMap['phone']] ?? '')),
                'position_of_interest' => trim((string) ($raw[$headerMap['position_of_interest']] ?? '')),
                'education' => trim((string) ($raw[$headerMap['education']] ?? '')),
                'experience' => trim((string) ($raw[$headerMap['experience']] ?? '')),
                'hr_notes' => trim((string) ($raw[$headerMap['hr_notes']] ?? '')),
            ];

            if ($rowError = $this->validateCandidatePayload($rowValues)) {
                $errors[] = ['row' => $line, 'message' => "Baris {$line}: {$rowError}"];
                continue;
            }

            $code = $prefix.'-CND-'.str_pad((string) $nextSeq, 2, '0', STR_PAD_LEFT);
            while (Candidate::where('tenant_id', $tenantId)->where('candidate_code', $code)->exists()) {
                $nextSeq++;
                $code = $prefix.'-CND-'.str_pad((string) $nextSeq, 2, '0', STR_PAD_LEFT);
            }
            $nextSeq++;

            $posTitle = $rowValues['position_of_interest'];
            $matchedReq = $openReqsByTitle->get(strtolower($posTitle));
            if ($matchedReq) {
                $touchedReqIds[$matchedReq->id] = true;
            }

            $now = now();
            $toInsert[] = [
                'tenant_id' => $tenantId,
                'branch_id' => $matchedReq?->branch_id ?? $defaultBranchId,
                'requisition_id' => $matchedReq?->id,
                'candidate_code' => $code,
                'full_name' => $rowValues['full_name'],
                'email' => $rowValues['email'],
                'phone' => $rowValues['phone'],
                'position_of_interest' => $posTitle,
                'education' => $rowValues['education'],
                'experience' => $rowValues['experience'],
                'source' => null,
                'cv_filename' => null,
                'hr_notes' => $rowValues['hr_notes'],
                'registered_by' => $registrarName,
                'registered_at' => $now,
                'status' => 'Register',
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($errors !== []) {
            return ApiResponse::error(
                'IMPORT_REJECTED',
                $errors[0]['message'],
                422,
                ['rows' => array_column($errors, 'message')]
            );
        }

        if ($toInsert !== []) {
            DB::transaction(function () use ($toInsert) {
                foreach (array_chunk($toInsert, 100) as $chunk) {
                    DB::table('candidates')->insert($chunk);
                }
            });

            foreach (array_keys($touchedReqIds) as $reqId) {
                $this->syncRequisitionMetrics((int) $reqId);
            }

            $this->audit->log($tenantId, $request->user()->id, 'candidate.imported', 'candidate', 0, null, [
                'imported_count' => count($toInsert),
                'failed_count' => count($errors),
            ]);
        }

        return ApiResponse::success([
            'imported_count' => count($toInsert),
            'failed_count' => count($errors),
            'errors' => array_slice($errors, 0, 20),
            'template_headers' => SimpleSpreadsheet::CANDIDATE_TEMPLATE_HEADERS,
        ], [], 201);
    }

    /** Exports plain text-only CSV (Excel readable) without registrar or source columns. */
    public function export(Request $request)
    {
        $query = $this->scopedCandidateQuery($request)->select([
            'candidate_code', 'full_name', 'email', 'phone', 'position_of_interest',
            'education', 'experience', 'cv_filename', 'hr_notes', 'status',
        ]);

        if ($status = trim((string) $request->input('status', ''))) {
            $query->whereRaw('LOWER(status) = ?', [strtolower($status)]);
        }
        if ($search = trim((string) $request->input('search', ''))) {
            $term = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(candidate_code) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(full_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(position_of_interest, \'\')) LIKE ?', [$term]);
            });
        }

        $rows = $query->orderByDesc('id')->get();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'wb');
            // UTF-8 BOM ensures Microsoft Excel opens accented/Indonesian text columns cleanly.
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, SimpleSpreadsheet::CANDIDATE_EXPORT_HEADERS);
            foreach ($rows as $row) {
                fputcsv($out, [
                    (string) $row->candidate_code,
                    (string) $row->full_name,
                    (string) $row->email,
                    (string) ($row->phone ?? ''),
                    (string) ($row->position_of_interest ?? ''),
                    (string) ($row->education ?? ''),
                    (string) ($row->experience ?? ''),
                    (string) ($row->cv_filename ?? ''),
                    (string) ($row->hr_notes ?? ''),
                    (string) $row->status,
                ]);
            }
            fclose($out);
        }, 'kandidat-talenta-'.now()->format('Ymd').'.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /** Downloads or inline-previews a candidate CV within active tenant scope. */
    public function downloadCv(Request $request, int $id)
    {
        $candidate = $this->scopedCandidateQuery($request)->whereKey($id)->first();

        if (!$candidate || empty($candidate->cv_content)) {
            return ApiResponse::error('CV_NOT_FOUND', 'File CV tidak ditemukan untuk kandidat ini.', 404);
        }

        $binary = base64_decode($candidate->cv_content, true);
        if ($binary === false) {
            return ApiResponse::error('CV_CORRUPTED', 'Dokumen CV tidak dapat dibaca.', 500);
        }

        $filename = preg_replace('/[^A-Za-z0-9._-]/', '_', (string) ($candidate->cv_filename ?: "{$candidate->candidate_code}_cv.pdf"));
        $disposition = $request->boolean('inline') ? 'inline' : 'attachment';

        return response($binary, 200, [
            'Content-Type' => $candidate->cv_mime ?: 'application/octet-stream',
            'Content-Disposition' => "{$disposition}; filename=\"{$filename}\"",
        ]);
    }

    private function canViewRegistrarAudit(): bool
    {
        $roleName = $this->tenantContext->role()?->name;

        return $this->tenantContext->isCrossTenantPlatformAdmin()
            || in_array($roleName, ['tenant_superadmin', 'platform_superadmin'], true);
    }

    private function maskRegistrarIfNeeded(Candidate $candidate, bool $canViewRegistrar): Candidate
    {
        if (!$canViewRegistrar) {
            $candidate->setAttribute('registered_by', null);
            $candidate->setAttribute('registered_at', null);
        }

        return $candidate;
    }

    /** Computes sequential {TENANT_CODE}-CND-XX code following existing records in the tenant. */
    private function nextSequenceState(int $tenantId): array
    {
        $prefix = strtoupper((string) (Tenant::whereKey($tenantId)->value('code') ?? 'CAND'));
        $existingCodes = Candidate::where('tenant_id', $tenantId)->pluck('candidate_code');
        $maxNum = 0;
        foreach ($existingCodes as $code) {
            if (preg_match('/(\d+)$/', (string) $code, $m)) {
                $maxNum = max($maxNum, (int) $m[1]);
            }
        }
        $nextSeq = $existingCodes->isEmpty() ? 1 : ($maxNum + 1);

        return [$prefix, $nextSeq];
    }

    private function generateCandidateCode(int $tenantId): string
    {
        [$prefix, $nextSeq] = $this->nextSequenceState($tenantId);
        do {
            $code = $prefix.'-CND-'.str_pad((string) $nextSeq, 2, '0', STR_PAD_LEFT);
            $nextSeq++;
        } while (Candidate::where('tenant_id', $tenantId)->where('candidate_code', $code)->exists());

        return $code;
    }

    private function resolveColumnMap(array $headers): array
    {
        $aliases = [
            'full_name' => ['full name', 'full_name', 'nama lengkap', 'nama kandidat'],
            'email' => ['email', 'email kandidat'],
            'phone' => ['phone', 'nomor telepon', 'no telepon', 'no hp', 'telepon'],
            'position_of_interest' => ['position of interest', 'position_of_interest', 'posisi minat', 'posisi'],
            'education' => ['education', 'pendidikan'],
            'experience' => ['experience', 'pengalaman'],
            'hr_notes' => ['hr notes', 'hr_notes', 'catatan hr'],
        ];

        $map = [];
        foreach ($headers as $rawHeader) {
            $normalized = strtolower(trim(preg_replace('/\s+/', ' ', $rawHeader)));
            foreach ($aliases as $field => $candidates) {
                if (in_array($normalized, $candidates, true) && !isset($map[$field])) {
                    $map[$field] = $rawHeader;
                }
            }
        }

        return $map;
    }

    private function pickField(array $row, array $headerMap, string $field): ?string
    {
        if (!isset($headerMap[$field])) {
            return null;
        }

        return $this->nullableTrim($row[$headerMap[$field]] ?? null);
    }

    /** Converts an approved (Hired) candidate into an Employee record idempotently and links hired_employee_id. */
    private function hireCandidateAsEmployee(Candidate $candidate, User $actor): ?Employee
    {
        if ($candidate->hired_employee_id) {
            $existing = Employee::find($candidate->hired_employee_id);
            if ($existing) {
                return $existing;
            }
        }

        $tenantId = (int) $candidate->tenant_id;
        $byEmail = Employee::where('tenant_id', $tenantId)
            ->whereRaw('LOWER(email) = ?', [strtolower($candidate->email)])
            ->first();
        if ($byEmail) {
            $candidate->update(['hired_employee_id' => $byEmail->id]);

            return $byEmail;
        }

        $req = $candidate->requisition_id
            ? Requisition::with('position')->find($candidate->requisition_id)
            : $this->findScopedRequisition($actor, $tenantId, $candidate->position_of_interest);
        if ($req && !$candidate->requisition_id) {
            $candidate->requisition_id = $req->id;
        }

        $actorLoc = $this->resolveScopedBranchAndDepartment($actor, $tenantId);
        $registrarLoc = ($actorLoc['branch_id'] === null && $candidate->registered_by)
            ? $this->resolveRegistrarLocation($candidate->registered_by, $tenantId)
            : ['branch_id' => null, 'department_id' => null];

        $branchId = $req?->branch_id
            ?? $candidate->branch_id
            ?? $actorLoc['branch_id']
            ?? $registrarLoc['branch_id']
            ?? Branch::where('tenant_id', $tenantId)->orderBy('id')->value('id');
        $deptId = $req?->department_id
            ?? ($branchId === $actorLoc['branch_id'] ? $actorLoc['department_id'] : null)
            ?? ($branchId === $registrarLoc['branch_id'] ? $registrarLoc['department_id'] : null)
            ?? Department::where('tenant_id', $tenantId)->where('branch_id', $branchId)->orderBy('id')->value('id')
            ?? Department::where('tenant_id', $tenantId)->orderBy('id')->value('id');

        if (!$branchId || !$deptId) {
            return null;
        }
        if ($candidate->branch_id !== $branchId) {
            $candidate->branch_id = $branchId;
        }

        $position = $req?->position;
        if (!$position && !empty($candidate->position_of_interest)) {
            $position = Position::where('tenant_id', $tenantId)
                ->whereRaw('LOWER(title) = ?', [strtolower($candidate->position_of_interest)])
                ->first();
        }

        $empNumber = $this->generateEmployeeNumber($tenantId);
        $baseSalary = $position ? (float) $position->base_salary_min : 6500000;

        $employee = Employee::create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'department_id' => $deptId,
            'position_id' => $position?->id,
            'employee_number' => $empNumber,
            'full_name' => $candidate->full_name,
            'email' => $candidate->email,
            'phone' => $candidate->phone,
            'employment_type' => 'permanent',
            'work_pattern' => 'fixed',
            'status' => 'active',
            'joined_at' => now()->toDateString(),
            'base_salary' => $baseSalary,
        ]);

        EmployeeAssignment::create([
            'tenant_id' => $tenantId,
            'employee_id' => $employee->id,
            'branch_id' => $branchId,
            'department_id' => $deptId,
            'position_id' => $position?->id,
            'effective_date' => $employee->joined_at,
            'reason' => "Auto-rekrutmen dari kandidat {$candidate->candidate_code}",
            'changed_by_user_id' => $actor->id,
        ]);

        $candidate->update(['hired_employee_id' => $employee->id]);

        $this->audit->log($tenantId, $actor->id, 'employee.auto_created_from_candidate', 'employee', $employee->id, null, [
            'candidate_id' => $candidate->id,
            'candidate_code' => $candidate->candidate_code,
            'employee_number' => $employee->employee_number,
        ]);

        return $employee;
    }

    /** Generates sequential {TENANT_CODE}-EMP-XXXX employee number per tenant. */
    private function generateEmployeeNumber(int $tenantId): string
    {
        $prefix = strtoupper((string) (Tenant::whereKey($tenantId)->value('code') ?? 'EMP'));
        $next = Employee::where('tenant_id', $tenantId)->count() + 1;
        do {
            $num = $prefix.'-EMP-'.str_pad((string) $next, 4, '0', STR_PAD_LEFT);
            $next++;
        } while (Employee::where('tenant_id', $tenantId)->where('employee_number', $num)->exists());

        return $num;
    }

    /** Recomputes real applicant & hired counts and auto-closes fulfilled requisitions. */
    private function syncRequisitionMetrics(int $requisitionId): void
    {
        $req = Requisition::find($requisitionId);
        if (!$req) {
            return;
        }

        $totalApplicants = Candidate::where('requisition_id', $req->id)->count();
        $hiredCount = Candidate::where('requisition_id', $req->id)->where('status', 'Hired')->count();

        $stage = $req->stage;
        $status = $req->status;
        if ($hiredCount >= (int) $req->headcount_needed) {
            $stage = 'fulfilled';
            $status = 'closed';
        } elseif ($totalApplicants > 0 && in_array($stage, ['open', 'screening'], true)) {
            $stage = 'in_progress';
            if ($status === 'closed') {
                $status = 'open';
            }
        }

        $req->update([
            'candidates_count' => $totalApplicants,
            'stage' => $stage,
            'status' => $status,
        ]);
    }

    private function nullableTrim(?string $value): ?string
    {
        $trimmed = trim((string) ($value ?? ''));

        return $trimmed === '' ? null : $trimmed;
    }

    /** Applies tenant and branch-level RBAC visibility to candidate queries. */
    private function scopedCandidateQuery(Request $request)
    {
        $query = Candidate::query();
        $this->scope->applyReadContextScope($query, $request->user(), $this->tenantContext, '', 'branch_id', null, null);

        return $query;
    }

    /** Resolves open requisitions only within the acting user's allowed branch/department scope. */
    private function findScopedRequisition(User $user, int $tenantId, ?string $title): ?Requisition
    {
        if ($title === null || trim($title) === '') {
            return null;
        }

        $q = Requisition::with('position')
            ->where('tenant_id', $tenantId)
            ->whereRaw('LOWER(position_title) = ?', [strtolower(trim($title))])
            ->where('status', '!=', 'closed');
        $this->scope->applyScope($q, $user, $tenantId, '', 'branch_id', 'department_id', null);

        return $q->orderBy('id')->first();
    }

    /** Returns the primary branch and department IDs constrained by the user's RBAC scope, or nulls if tenant-wide. */
    private function resolveScopedBranchAndDepartment(User $user, int $tenantId): array
    {
        $scopes = $this->scope->scopesFor($user, $tenantId);
        if ($scopes->contains('scope_type', 'tenant')) {
            return ['branch_id' => null, 'department_id' => null];
        }

        $branchIds = $scopes->where('scope_type', 'branch')->pluck('scope_id')->filter()->values();
        $deptIds = $scopes->where('scope_type', 'department')->pluck('scope_id')->filter()->values();

        $deptId = $deptIds->first()
            ?? ($branchIds->isNotEmpty()
                ? Department::where('tenant_id', $tenantId)->whereIn('branch_id', $branchIds)->orderBy('id')->value('id')
                : null);

        $branchId = $branchIds->first()
            ?? ($deptId ? Department::whereKey($deptId)->value('branch_id') : null);

        return [
            'branch_id' => $branchId ? (int) $branchId : null,
            'department_id' => $deptId ? (int) $deptId : null,
        ];
    }

    private function resolveRegistrarLocation(string $registrarName, int $tenantId): array
    {
        $registrar = User::where('name', $registrarName)->first();

        return $registrar
            ? $this->resolveScopedBranchAndDepartment($registrar, $tenantId)
            : ['branch_id' => null, 'department_id' => null];
    }

    /** Validates PDF magic bytes and rejects empty or disguised HTML/script payloads. */
    private function validatePdfBinary(string $rawBytes): ?string
    {
        if (trim($rawBytes) === '') {
            return 'File CV PDF tidak boleh kosong.';
        }
        if (!str_starts_with(ltrim($rawBytes), '%PDF-')) {
            return 'File CV harus berupa dokumen PDF asli yang valid.';
        }
        if (preg_match('/(<!doctype\s+html|<html\b|<script\b|<iframe\b|<\?php|javascript:)/i', $rawBytes)) {
            return 'File PDF ditolak karena mengandung kode HTML/script yang tidak aman.';
        }

        return null;
    }

    /** Blocks empty required candidate fields, invalid formats, HTML/XSS, formulas, and phishing URLs. */
    private function validateCandidatePayload(array $fields): ?string
    {
        $requiredLabels = [
            'full_name' => 'Full Name',
            'email' => 'Email',
            'phone' => 'Phone',
            'position_of_interest' => 'Position of Interest',
            'education' => 'Education',
            'experience' => 'Experience',
            'hr_notes' => 'HR Notes',
        ];

        foreach ($requiredLabels as $key => $label) {
            if (trim((string) ($fields[$key] ?? '')) === '') {
                return "{$label} wajib diisi dan tidak boleh kosong.";
            }
        }

        $email = trim((string) $fields['email']);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return 'Format Email kandidat tidak valid.';
        }

        $phone = trim((string) $fields['phone']);
        if (!preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/', $phone)) {
            return 'Format Phone harus berisi nomor telepon yang valid (7-25 karakter angka).';
        }

        foreach ($fields as $key => $value) {
            if ($value !== null && $this->containsUnsafeOrPhishingContent((string) $value)) {
                return "Kolom {$key} ditolak karena mengandung HTML, script, formula, atau tautan phishing.";
            }
        }

        return null;
    }

    private function containsUnsafeOrPhishingContent(string $value): bool
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            return false;
        }

        return (bool) preg_match('/(<\s*\/?\s*[a-zA-Z!\/?][^>]*>|<\?php|\?>|javascript:|vbscript:|data\s*:\s*text\/html|on(?:error|load|click|mouseover|focus|submit|input)\s*=|https?:\/\/|ftp:\/\/|\bwww\.[a-z0-9-]+\.|^[=@]|^[+-]\s*[a-zA-Z_])/i', $trimmed);
    }
}
