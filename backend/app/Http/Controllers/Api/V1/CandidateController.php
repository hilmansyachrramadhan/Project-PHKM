<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Candidate;
use App\Services\AuditLogger;
use App\Services\DataScopeService;
use App\Services\TenantContext;
use App\Support\ApiResponse;
use App\Support\SimpleSpreadsheet;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Throwable;

/** Manages recruitment talent candidates, form input, Excel template/import/export, and CV downloads. */
class CandidateController extends Controller
{
    public function __construct(
        private TenantContext $tenantContext,
        private DataScopeService $scope,
        private AuditLogger $audit,
    ) {}

    /** Lists candidates paginated up to 10 rows per page, respecting tenant or Semua PT scope. */
    public function index(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 10), 1), 10);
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

        return ApiResponse::success($paginator->items(), [
            'page' => $paginator->currentPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'last_page' => $paginator->lastPage(),
        ]);
    }

    /** Creates one candidate talent record with automatic Candidate ID and optional CV upload. */
    public function store(Request $request)
    {
        $tenantId = (int) $this->tenantContext->id();
        $data = $request->validate([
            'candidate_code' => ['nullable', 'string', 'max:64'],
            'full_name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:180'],
            'phone' => ['nullable', 'string', 'max:64'],
            'position_of_interest' => ['nullable', 'string', 'max:180'],
            'education' => ['required', 'string', 'max:120'],
            'experience' => ['nullable', 'string', 'max:500'],
            'source' => ['nullable', 'string', 'max:120'],
            'cv_filename' => ['nullable', 'string', 'max:255'],
            'cv_file' => ['nullable', 'file', 'mimes:pdf,doc,docx', 'max:2048'],
            'hr_notes' => ['nullable', 'string', 'max:2000'],
            'registered_by' => ['nullable', 'string', 'max:150'],
            'registered_at' => ['nullable', 'date'],
            'status' => ['required', Rule::in(['Registered', 'Active'])],
        ]);

        $cvFilename = isset($data['cv_filename']) ? trim((string) $data['cv_filename']) : null;
        $cvMime = null;
        $cvContent = null;

        if ($request->hasFile('cv_file')) {
            $file = $request->file('cv_file');
            $cvFilename = $file->getClientOriginalName();
            $cvMime = $file->getMimeType() ?: 'application/octet-stream';
            $cvContent = base64_encode((string) file_get_contents($file->getRealPath()));
        }

        $code = trim((string) ($data['candidate_code'] ?? ''));
        if ($code === '') {
            $code = $this->generateCandidateCode($tenantId);
        }

        $registeredAt = !empty($data['registered_at'])
            ? Carbon::parse($data['registered_at'])
            : now();

        $candidate = Candidate::create([
            'tenant_id' => $tenantId,
            'candidate_code' => $code,
            'full_name' => trim($data['full_name']),
            'email' => trim($data['email']),
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'position_of_interest' => $this->nullableTrim($data['position_of_interest'] ?? null),
            'education' => trim($data['education']),
            'experience' => $this->nullableTrim($data['experience'] ?? null),
            'source' => $this->nullableTrim($data['source'] ?? null),
            'cv_filename' => $cvFilename !== '' ? $cvFilename : null,
            'cv_mime' => $cvMime,
            'cv_content' => $cvContent,
            'hr_notes' => $this->nullableTrim($data['hr_notes'] ?? null),
            'registered_by' => $this->nullableTrim($data['registered_by'] ?? null) ?? $request->user()->name,
            'registered_at' => $registeredAt,
            'status' => $data['status'],
        ]);

        $this->audit->log($tenantId, $request->user()->id, 'candidate.created', 'candidate', $candidate->id, null, [
            'candidate_code' => $candidate->candidate_code,
            'full_name' => $candidate->full_name,
            'status' => $candidate->status,
        ]);

        return ApiResponse::success($candidate->load('tenant:id,code,name'), [], 201);
    }

    /** Downloads an Excel .xlsx import template whose column headers match the importer 1:1. */
    public function template()
    {
        $binary = SimpleSpreadsheet::buildXlsxBinary(SimpleSpreadsheet::CANDIDATE_HEADERS, [], 'Template Kandidat');

        return response($binary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="template-impor-kandidat.xlsx"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /** Imports candidates directly from an uploaded .xlsx or .csv matching the template schema. */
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
                'Kolom wajib "Full Name" dan "Email" tidak ditemukan. Gunakan tombol Download Template agar header sesuai.',
                422
            );
        }

        $tenantId = (int) $this->tenantContext->id();
        $defaultRegistrar = $request->user()->name;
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

            $rawStatus = trim((string) ($headerMap['status'] ?? null ? ($raw[$headerMap['status']] ?? '') : ''));
            $status = $this->normalizeStatus($rawStatus);
            if ($status === null) {
                $errors[] = ['row' => $line, 'message' => "Status '{$rawStatus}' harus 'Registered' atau 'Active'."];
                continue;
            }

            $rawRegAt = trim((string) ($headerMap['registered_at'] ?? null ? ($raw[$headerMap['registered_at']] ?? '') : ''));
            $registeredAt = $this->parseSpreadsheetDate($rawRegAt);

            $code = trim((string) ($headerMap['candidate_code'] ?? null ? ($raw[$headerMap['candidate_code']] ?? '') : ''));
            if ($code === '') {
                $code = $this->generateCandidateCode($tenantId);
            }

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
                'source' => $this->pickField($raw, $headerMap, 'source'),
                'cv_filename' => $this->pickField($raw, $headerMap, 'cv_filename'),
                'hr_notes' => $this->pickField($raw, $headerMap, 'hr_notes'),
                'registered_by' => $this->pickField($raw, $headerMap, 'registered_by') ?? $defaultRegistrar,
                'registered_at' => $registeredAt,
                'status' => $status,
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
            'template_headers' => SimpleSpreadsheet::CANDIDATE_HEADERS,
        ], [], 201);
    }

    /** Exports plain text-only CSV (Excel readable) matching the exact import template headers. */
    public function export(Request $request)
    {
        $query = Candidate::query()->select([
            'candidate_code', 'full_name', 'email', 'phone', 'position_of_interest',
            'education', 'experience', 'source', 'cv_filename', 'hr_notes',
            'registered_by', 'registered_at', 'status', 'created_at',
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
            fputcsv($out, SimpleSpreadsheet::CANDIDATE_HEADERS);
            foreach ($rows as $row) {
                fputcsv($out, [
                    (string) $row->candidate_code,
                    (string) $row->full_name,
                    (string) $row->email,
                    (string) ($row->phone ?? ''),
                    (string) ($row->position_of_interest ?? ''),
                    (string) ($row->education ?? ''),
                    (string) ($row->experience ?? ''),
                    (string) ($row->source ?? ''),
                    (string) ($row->cv_filename ?? ''),
                    (string) ($row->hr_notes ?? ''),
                    (string) ($row->registered_by ?? ''),
                    $row->registered_at ? $row->registered_at->format('Y-m-d') : ($row->created_at?->format('Y-m-d') ?? ''),
                    (string) $row->status,
                ]);
            }
            fclose($out);
        }, 'kandidat-talenta-'.now()->format('Ymd').'.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /** Downloads an uploaded candidate CV document within active tenant scope. */
    public function downloadCv(int $id)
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

        return response($binary, 200, [
            'Content-Type' => $candidate->cv_mime ?: 'application/octet-stream',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ]);
    }

    private function generateCandidateCode(int $tenantId): string
    {
        do {
            $code = 'CND-'.now()->format('Ymd').'-'.strtoupper(Str::random(4));
        } while (Candidate::where('tenant_id', $tenantId)->where('candidate_code', $code)->exists());

        return $code;
    }

    private function resolveColumnMap(array $headers): array
    {
        $aliases = [
            'candidate_code' => ['candidate id', 'candidate_id', 'candidate_code', 'id kandidat'],
            'full_name' => ['full name', 'full_name', 'nama lengkap', 'nama kandidat'],
            'email' => ['email', 'email kandidat'],
            'phone' => ['phone', 'nomor telepon', 'no telepon', 'no hp', 'telepon'],
            'position_of_interest' => ['position of interest', 'position_of_interest', 'posisi minat', 'posisi'],
            'education' => ['education', 'pendidikan'],
            'experience' => ['experience', 'pengalaman'],
            'source' => ['source', 'asal kandidat', 'sumber'],
            'cv_filename' => ['cv', 'cv_filename', 'dokumen kandidat', 'dokumen cv'],
            'hr_notes' => ['hr notes', 'hr_notes', 'catatan hr'],
            'registered_by' => ['registered by', 'registered_by', 'didaftarkan oleh', 'hr yang mendaftarkan'],
            'registered_at' => ['registered at', 'registered_at', 'tanggal registrasi', 'tgl registrasi'],
            'status' => ['status'],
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

    private function normalizeStatus(string $value): ?string
    {
        if ($value === '') {
            return 'Registered';
        }
        $lower = strtolower($value);
        if ($lower === 'registered') {
            return 'Registered';
        }
        if ($lower === 'active') {
            return 'Active';
        }

        return null;
    }

    private function parseSpreadsheetDate(string $value): Carbon
    {
        if ($value === '') {
            return now();
        }
        // Handle numeric Excel serial dates (days since 1899-12-30).
        if (is_numeric($value) && (float) $value > 20000 && (float) $value < 90000) {
            return Carbon::create(1899, 12, 30, 0, 0, 0)->addDays((int) floor((float) $value));
        }
        try {
            return Carbon::parse($value);
        } catch (Throwable) {
            return now();
        }
    }
}
