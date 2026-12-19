<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Candidate;
use App\Models\Tenant;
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

        $query = Candidate::query()
            ->with('tenant:id,code,name')
            ->select([
                'id', 'tenant_id', 'candidate_code', 'full_name', 'email',
                'phone', 'position_of_interest', 'education', 'experience',
                'source', 'cv_filename', 'cv_mime', 'hr_notes',
                'registered_by', 'registered_at', 'status', 'created_at',
            ])
            ->selectRaw("CASE WHEN cv_content IS NOT NULL AND cv_content <> '' THEN 1 ELSE 0 END as has_cv_file");

        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);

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
            'full_name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:180'],
            'phone' => ['nullable', 'string', 'max:64'],
            'position_of_interest' => ['nullable', 'string', 'max:180'],
            'education' => ['required', 'string', 'max:120'],
            'experience' => ['nullable', 'string', 'max:500'],
            'source' => ['nullable', 'string', 'max:120'],
            'cv_file' => ['nullable', 'file', 'mimes:pdf,doc,docx', 'max:5120'],
            'hr_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $cvFilename = null;
        $cvMime = null;
        $cvContent = null;

        if ($request->hasFile('cv_file')) {
            $file = $request->file('cv_file');
            $rawBytes = file_get_contents($file->getRealPath());
            if ($rawBytes === false || $rawBytes === '') {
                return ApiResponse::error('EMPTY_CV_FILE', 'File CV tidak boleh kosong (0 byte).', 422);
            }
            $cvFilename = $file->getClientOriginalName();
            $cvMime = $file->getMimeType() ?: 'application/octet-stream';
            $cvContent = base64_encode($rawBytes);
        }

        $candidate = Candidate::create([
            'tenant_id' => $tenantId,
            'candidate_code' => $this->generateCandidateCode($tenantId),
            'full_name' => trim($data['full_name']),
            'email' => trim($data['email']),
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'position_of_interest' => $this->nullableTrim($data['position_of_interest'] ?? null),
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

        $this->audit->log($tenantId, $request->user()->id, 'candidate.created', 'candidate', $candidate->id, null, [
            'candidate_code' => $candidate->candidate_code,
            'full_name' => $candidate->full_name,
            'status' => $candidate->status,
        ]);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded($candidate->load('tenant:id,code,name'), $this->canViewRegistrarAudit()),
            [],
            201
        );
    }

    /** Updates candidate profile fields while keeping Candidate ID and original registrar metadata immutable. */
    public function update(Request $request, int $id)
    {
        $query = Candidate::query()->whereKey($id);
        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);
        $candidate = $query->first();

        if (!$candidate) {
            return ApiResponse::error('CANDIDATE_NOT_FOUND', 'Data kandidat tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:180'],
            'phone' => ['nullable', 'string', 'max:64'],
            'position_of_interest' => ['nullable', 'string', 'max:180'],
            'education' => ['required', 'string', 'max:120'],
            'experience' => ['nullable', 'string', 'max:500'],
            'source' => ['nullable', 'string', 'max:120'],
            'hr_notes' => ['nullable', 'string', 'max:2000'],
            'status' => ['required', Rule::in(array_merge(self::RECRUITMENT_STAGES, self::LEGACY_STATUSES))],
        ]);

        $before = $candidate->only(['full_name', 'email', 'phone', 'position_of_interest', 'education', 'experience', 'status']);
        $candidate->update([
            'full_name' => trim($data['full_name']),
            'email' => trim($data['email']),
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'position_of_interest' => $this->nullableTrim($data['position_of_interest'] ?? null),
            'education' => trim($data['education']),
            'experience' => $this->nullableTrim($data['experience'] ?? null),
            'source' => $this->nullableTrim($data['source'] ?? null),
            'hr_notes' => $this->nullableTrim($data['hr_notes'] ?? null),
            'status' => $data['status'],
        ]);

        $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.updated', 'candidate', $candidate->id, $before, [
            'candidate_code' => $candidate->candidate_code,
            'full_name' => $candidate->full_name,
            'status' => $candidate->status,
        ]);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded($candidate->load('tenant:id,code,name'), $this->canViewRegistrarAudit())
        );
    }

    /** Advances a candidate along the 6-stage recruitment pipeline (Register -> HR Interview -> Technical Test -> User Interview -> Approval -> Hired/Rejected). */
    public function advanceStage(Request $request, int $id)
    {
        $query = Candidate::query()->whereKey($id);
        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);
        $candidate = $query->first();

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
        $candidate->update($updates);

        $this->audit->log($candidate->tenant_id, $request->user()->id, 'candidate.stage_updated', 'candidate', $candidate->id, $before, [
            'candidate_code' => $candidate->candidate_code,
            'status' => $candidate->status,
        ]);

        return ApiResponse::success(
            $this->maskRegistrarIfNeeded($candidate->load('tenant:id,code,name'), $this->canViewRegistrarAudit())
        );
    }

    /** Uploads or replaces candidate CV (max 5 MB, multipart or chunked base64 for serverless limits). */
    public function uploadCv(Request $request, int $id)
    {
        $query = Candidate::query()->whereKey($id);
        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);
        $candidate = $query->first();

        if (!$candidate) {
            return ApiResponse::error('CANDIDATE_NOT_FOUND', 'Data kandidat tidak ditemukan.', 404);
        }

        if ($request->hasFile('cv_file')) {
            $request->validate([
                'cv_file' => ['required', 'file', 'mimes:pdf,doc,docx', 'max:5120'],
            ]);
            $file = $request->file('cv_file');
            $rawBytes = file_get_contents($file->getRealPath());
            if ($rawBytes === false || $rawBytes === '') {
                return ApiResponse::error('EMPTY_CV_FILE', 'File CV tidak boleh kosong (0 byte).', 422);
            }

            $candidate->update([
                'cv_filename' => $file->getClientOriginalName(),
                'cv_mime' => $file->getMimeType() ?: 'application/octet-stream',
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
        if (!in_array($ext, ['pdf', 'doc', 'docx'], true)) {
            return ApiResponse::error('INVALID_CV_FORMAT', 'Format CV harus PDF, DOC, atau DOCX.', 422);
        }

        $newContent = (int) $data['chunk_index'] === 0
            ? $data['chunk_data']
            : ((string) ($candidate->cv_content ?? '')).$data['chunk_data'];

        if (strlen($newContent) > (int) ceil(self::MAX_CV_BYTES * 4 / 3) + 16) {
            return ApiResponse::error('CV_TOO_LARGE', 'Ukuran file CV melebihi batas maksimal 5 MB.', 422);
        }

        $candidate->cv_filename = basename($data['cv_filename']);
        $candidate->cv_mime = $data['cv_mime'] ?: match ($ext) {
            'pdf' => 'application/pdf',
            'doc' => 'application/msword',
            default => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        };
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
        $query = Candidate::query()->whereKey($id);
        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);
        $candidate = $query->first();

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

    /** Imports candidates from .xlsx or .csv; generates sequential IDs, defaults Status=Registered, and captures active user as registrar. */
    public function import(Request $request)
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:xlsx,csv,txt', 'max:5120'],
        ]);

        try {
            $parsed = SimpleSpreadsheet::parseUploadedFile($request->file('file'));
        } catch (Throwable $e) {
            return ApiResponse::error('INVALID_SPREADSHEET', $e->getMessage(), 422);
        }

        $headerMap = $this->resolveColumnMap($parsed['headers']);
        if (!isset($headerMap['full_name']) || !isset($headerMap['email'])) {
            return ApiResponse::error(
                'TEMPLATE_MISMATCH',
                'Kolom wajib "Full Name" dan "Email" tidak ditemukan. Gunakan tombol Template Excel agar header sesuai.',
                422
            );
        }

        $tenantId = (int) $this->tenantContext->id();
        $registrarName = $request->user()->name;
        [$prefix, $nextSeq] = $this->nextSequenceState($tenantId);
        $toInsert = [];
        $errors = [];

        foreach ($parsed['rows'] as $entry) {
            $line = $entry['line'];
            $raw = $entry['data'];

            $fullName = trim((string) ($raw[$headerMap['full_name']] ?? ''));
            $email = trim((string) ($raw[$headerMap['email']] ?? ''));
            if ($fullName === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = ['row' => $line, 'message' => 'Full Name wajib diisi dan Email harus valid.'];
                continue;
            }

            $code = $prefix.'-CND-'.str_pad((string) $nextSeq, 2, '0', STR_PAD_LEFT);
            while (Candidate::where('tenant_id', $tenantId)->where('candidate_code', $code)->exists()) {
                $nextSeq++;
                $code = $prefix.'-CND-'.str_pad((string) $nextSeq, 2, '0', STR_PAD_LEFT);
            }
            $nextSeq++;

            $now = now();
            $toInsert[] = [
                'tenant_id' => $tenantId,
                'candidate_code' => $code,
                'full_name' => $fullName,
                'email' => $email,
                'phone' => $this->pickField($raw, $headerMap, 'phone'),
                'position_of_interest' => $this->pickField($raw, $headerMap, 'position_of_interest'),
                'education' => $this->pickField($raw, $headerMap, 'education') ?? '-',
                'experience' => $this->pickField($raw, $headerMap, 'experience'),
                'source' => null,
                'cv_filename' => null,
                'hr_notes' => $this->pickField($raw, $headerMap, 'hr_notes'),
                'registered_by' => $registrarName,
                'registered_at' => $now,
                'status' => 'Register',
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($toInsert === [] && $errors !== []) {
            return ApiResponse::error('IMPORT_NO_VALID_ROWS', $errors[0]['message'], 422, ['rows' => array_column($errors, 'message')]);
        }

        if ($toInsert !== []) {
            DB::transaction(function () use ($toInsert) {
                foreach (array_chunk($toInsert, 100) as $chunk) {
                    DB::table('candidates')->insert($chunk);
                }
            });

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
        $query = Candidate::query()->select([
            'candidate_code', 'full_name', 'email', 'phone', 'position_of_interest',
            'education', 'experience', 'cv_filename', 'hr_notes', 'status',
        ]);
        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);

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
        $query = Candidate::query()->whereKey($id);
        $this->scope->applyTenantOrAllFilter($query, $this->tenantContext);
        $candidate = $query->first();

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

    private function nullableTrim(?string $value): ?string
    {
        $trimmed = trim((string) ($value ?? ''));

        return $trimmed === '' ? null : $trimmed;
    }
}
