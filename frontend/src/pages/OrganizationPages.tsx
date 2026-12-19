import { useEffect, useState, type FormEvent } from 'react';
import { FileDropzone, IconButton, KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, downloadAuthenticatedFile, fetchAuthenticatedBlob, formatIdr } from '../lib/api';

interface Branch {
  id: number;
  code: string;
  name: string;
  city: string;
  region: string;
  kpi_score: string;
  employees_count: number;
}

interface Department {
  id: number;
  code: string;
  name: string;
  branch?: { id: number; name: string };
}

export function OrganizationStructurePage() {
  const { scopeKey } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);

  useEffect(() => {
    apiRequest<{ branches: Branch[]; departments: Department[] }>('/organization/units').then((res) => {
      setBranches(res.data.branches);
      setDepartments(res.data.departments);
      setSelectedDept(res.data.departments[0] || null);
    });
  }, [scopeKey]);

  return (
    <div>
      <PageHeader title="Struktur Organisasi" subtitle="Cabang, unit bisnis, dan departemen dinamis per tenant." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
            <h2 className="text-sm font-semibold mb-3">Departemen & Unit Kerja ({departments.length})</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {departments.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDept(d)}
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    selectedDept?.id === d.id
                      ? 'border-light-secondary bg-light-surface-container-low'
                      : 'border-light-outline-variant hover:bg-light-surface-container-low/50'
                  }`}
                >
                  <div className="text-xs font-mono text-light-on-surface-variant">{d.code}</div>
                  <div className="text-sm font-semibold mt-1">{d.name}</div>
                  <div className="text-xs text-light-on-surface-variant mt-1">{d.branch?.name || 'Korporat'}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
            <h2 className="text-sm font-semibold mb-3">Daftar Cabang ({branches.length})</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {branches.map((b) => (
                <div key={b.id} className="p-3 rounded border border-light-outline-variant flex justify-between items-center">
                  <div>
                    <div className="text-sm font-semibold">{b.name}</div>
                    <div className="text-xs text-light-on-surface-variant">{b.city} · {b.region}</div>
                  </div>
                  <span className="text-xs font-semibold tabular-nums">{b.employees_count} SDM</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 h-fit">
          <div className="text-xs font-semibold uppercase tracking-wider text-light-cyan">Inspektor Unit Kerja</div>
          {selectedDept ? (
            <div className="mt-3 space-y-2 text-sm">
              <div className="text-lg font-semibold">{selectedDept.name}</div>
              <div>Kode: <span className="font-mono">{selectedDept.code}</span></div>
              <div>Lokasi Induk: <strong>{selectedDept.branch?.name || 'Korporat'}</strong></div>
              <div>Status: <StatusBadge status="active" /></div>
            </div>
          ) : (
            <p className="text-sm text-light-on-surface-variant mt-2">Pilih departemen untuk melihat detail.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function PositionsPage() {
  const { scopeKey, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [positions, setPositions] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ code: '', title: '', job_family: 'Operasional', job_level: 'L4', headcount_target: '2', base_salary_min: '8000000', base_salary_max: '12000000' });

  const load = () => apiRequest<any[]>('/positions').then((r) => setPositions(r.data)).catch((e) => showToast(e.message, 'error'));
  useEffect(() => { load(); }, [scopeKey]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/positions', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          headcount_target: Number(form.headcount_target),
          base_salary_min: Number(form.base_salary_min),
          base_salary_max: Number(form.base_salary_max),
        }),
      });
      setShowAdd(false);
      showToast(`Posisi "${form.title}" berhasil dibuat.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat posisi.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Posisi & Jabatan"
        subtitle="Rumpun jabatan, grade, target headcount, dan rentang gaji per tenant."
        actions={
          hasPermission('hr.organization.manage') && (
            <button type="button" onClick={() => setShowAdd(true)} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              + Buat Posisi Baru
            </button>
          )
        }
      />
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr>
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Jabatan</th>
              <th className="px-4 py-3">Rumpun & Level</th>
              <th className="px-4 py-3">Target SDM</th>
              <th className="px-4 py-3">Rentang Gaji</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {positions.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                <td className="px-4 py-3 font-medium">{p.title}</td>
                <td className="px-4 py-3 text-xs">{p.job_family} · {p.job_level}</td>
                <td className="px-4 py-3 tabular-nums">{p.headcount_target}</td>
                <td className="px-4 py-3 text-xs tabular-nums">{formatIdr(p.base_salary_min)} – {formatIdr(p.base_salary_max)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SlideDrawer open={showAdd} title="Buat Posisi Baru" onClose={() => setShowAdd(false)} footer={
        <>
          <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
          <button type="submit" form="pos-form" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Simpan</button>
        </>
      }>
        <form id="pos-form" onSubmit={handleSubmit} className="space-y-3">
          <div><label htmlFor="pos-code" className="block text-xs font-semibold mb-1">Kode</label><input id="pos-code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="POS-OPS-09" className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="pos-title" className="block text-xs font-semibold mb-1">Nama Jabatan</label><input id="pos-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="pos-fam" className="block text-xs font-semibold mb-1">Rumpun</label><input id="pos-fam" required value={form.job_family} onChange={(e) => setForm({ ...form, job_family: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="pos-lvl" className="block text-xs font-semibold mb-1">Level</label><input id="pos-lvl" required value={form.job_level} onChange={(e) => setForm({ ...form, job_level: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
        </form>
      </SlideDrawer>
    </div>
  );
}

interface CandidateItem {
  id: number;
  tenant_id: number;
  tenant?: { id: number; code: string; name: string };
  requisition_id?: number | null;
  hired_employee_id?: number | null;
  requisition?: { id: number; position_title: string; status: string; stage: string } | null;
  hired_employee?: { id: number; employee_number: string; full_name: string } | null;
  candidate_code: string;
  full_name: string;
  email: string;
  phone?: string | null;
  position_of_interest?: string | null;
  education: string;
  experience?: string | null;
  source?: string | null;
  cv_filename?: string | null;
  cv_mime?: string | null;
  has_cv_file?: boolean;
  hr_notes?: string | null;
  registered_by?: string | null;
  registered_at?: string | null;
  status: string;
}

const DIRECT_CV_LIMIT = 3 * 1024 * 1024;
const CHUNK_RAW_BYTES = 2_400_000; // Multiple of 3 bytes so base64 chunks concatenate cleanly under Vercel 4.5 MB limit.

const RECRUITMENT_STAGES = [
  { key: 'Register', label: '1. Register', desc: 'HR mendaftarkan kandidat dan mengunggah CV.' },
  { key: 'HR Interview', label: '2. HR Interview', desc: 'HR melakukan wawancara awal untuk mengevaluasi latar belakang dan kesesuaian kandidat.' },
  { key: 'Technical Test', label: '3. Technical Test', desc: 'Kandidat menjalani tes sesuai posisi dan kompetensi yang dibutuhkan.' },
  { key: 'User Interview', label: '4. User Interview', desc: 'Kandidat diwawancarai oleh user atau calon atasan dari departemen terkait.' },
  { key: 'Approval', label: '5. Approval', desc: 'HR atau hiring manager memberikan keputusan akhir.' },
  { key: 'Hired / Rejected', label: '6. Hired / Rejected', desc: 'Kandidat diterima atau tidak dilanjutkan.' },
] as const;

function normalizeStage(status: string): string {
  if (status === 'Registered' || status === 'Active') return 'Register';
  if (status === 'interview') return 'HR Interview';
  return status;
}

function getNextStage(status: string): string | null {
  const cur = normalizeStage(status);
  if (cur === 'Register') return 'HR Interview';
  if (cur === 'HR Interview') return 'Technical Test';
  if (cur === 'Technical Test') return 'User Interview';
  if (cur === 'User Interview') return 'Approval';
  return null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function uploadCandidateCvFile(candidateId: number, file: File): Promise<void> {
  if (file.size <= DIRECT_CV_LIMIT) {
    const body = new FormData();
    body.append('cv_file', file);
    await apiRequest(`/candidates/${candidateId}/cv`, { method: 'POST', body });
    return;
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const totalChunks = Math.ceil(buffer.length / CHUNK_RAW_BYTES);
  for (let idx = 0; idx < totalChunks; idx++) {
    const slice = buffer.subarray(idx * CHUNK_RAW_BYTES, (idx + 1) * CHUNK_RAW_BYTES);
    await apiRequest(`/candidates/${candidateId}/cv`, {
      method: 'POST',
      body: JSON.stringify({
        chunk_data: uint8ToBase64(slice),
        chunk_index: idx,
        total_chunks: totalChunks,
        cv_filename: file.name,
        cv_mime: file.type || undefined,
      }),
    });
  }
}

export function RecruitmentPage() {
  const { scopeKey, allTenantsMode, activeTenant, hasPermission, context, isPlatformSuperadmin } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('hr.recruitment.manage');
  const fallbackAdmin = isPlatformSuperadmin || context?.role?.name === 'tenant_superadmin';

  const [activeTab, setActiveTab] = useState<'candidates' | 'requisitions'>('candidates');
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [meta, setMeta] = useState<{
    page: number;
    per_page: number;
    total: number;
    last_page: number;
    next_candidate_code: string;
    can_view_registrar: boolean;
  }>({
    page: 1,
    per_page: 10,
    total: 0,
    last_page: 1,
    next_candidate_code: 'Otomatis',
    can_view_registrar: fallbackAdmin,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reqDrawerOpen, setReqDrawerOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState<CandidateItem | null>(null);
  const [processCandidate, setProcessCandidate] = useState<CandidateItem | null>(null);
  const [processNotes, setProcessNotes] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    requisition_id: '',
    full_name: '',
    email: '',
    phone: '',
    position_of_interest: '',
    education: 'S1',
    experience: '',
    source: '',
    hr_notes: '',
    status: 'Register',
  });
  const [reqForm, setReqForm] = useState({
    branch_id: '',
    department_id: '',
    position_id: '',
    position_title: '',
    headcount_needed: '1',
    reason: '',
  });
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importSummary, setImportSummary] = useState<{
    imported_count: number;
    failed_count: number;
    errors: { row: number; message: string }[];
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [previewState, setPreviewState] = useState<{
    open: boolean;
    candidateId: number | null;
    title: string;
    filename: string;
    url: string | null;
    isPdf: boolean;
    loading: boolean;
    error: string | null;
  }>({
    open: false,
    candidateId: null,
    title: '',
    filename: '',
    url: null,
    isPdf: false,
    loading: false,
    error: null,
  });

  const loadRequisitions = async () => {
    try {
      const r = await apiRequest<any[]>('/requisitions');
      setRequisitions(r.data);
    } catch {
      // Abaikan jika endpoint belum tersedia
    }
  };

  useEffect(() => {
    setPage(1);
  }, [scopeKey]);

  useEffect(() => {
    loadRequisitions();
    apiRequest<{ branches: any[]; departments: any[] }>('/organization/units')
      .then((r) => {
        setBranches(r.data.branches || []);
        setDepartments(r.data.departments || []);
      })
      .catch(() => {});
    apiRequest<any[]>('/positions')
      .then((r) => setPositions(r.data || []))
      .catch(() => {});
  }, [scopeKey]);

  useEffect(() => {
    return () => {
      if (previewState.url) URL.revokeObjectURL(previewState.url);
    };
  }, [previewState.url]);

  const loadCandidates = async (targetPage = page) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ per_page: '10', page: String(targetPage) });
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<CandidateItem[]>(`/candidates?${qs.toString()}`);
      setCandidates(res.data || []);
      setMeta({
        page: Number(res.meta?.page ?? targetPage),
        per_page: Number(res.meta?.per_page ?? 10),
        total: Number(res.meta?.total ?? (res.data?.length || 0)),
        last_page: Number(res.meta?.last_page ?? 1),
        next_candidate_code: String(res.meta?.next_candidate_code || 'Otomatis'),
        can_view_registrar: Boolean(res.meta?.can_view_registrar ?? fallbackAdmin),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat daftar kandidat.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCandidates(page);
  }, [scopeKey, page, search, statusFilter]);

  const closePreview = () => {
    setPreviewState((prev) => {
      if (prev.url) URL.revokeObjectURL(prev.url);
      return { open: false, candidateId: null, title: '', filename: '', url: null, isPdf: false, loading: false, error: null };
    });
  };

  const openLocalFilePreview = (file: File) => {
    const url = URL.createObjectURL(file);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    setPreviewState({
      open: true,
      candidateId: null,
      title: form.full_name || 'Pratinjau CV Baru',
      filename: file.name,
      url,
      isPdf,
      loading: false,
      error: null,
    });
  };

  const openCandidateCvPreview = async (c: CandidateItem) => {
    setPreviewState({
      open: true,
      candidateId: c.id,
      title: `${c.full_name} (${c.candidate_code})`,
      filename: c.cv_filename || `${c.candidate_code}-cv.pdf`,
      url: null,
      isPdf: false,
      loading: true,
      error: null,
    });
    try {
      const { blob, filename, mime } = await fetchAuthenticatedBlob(
        `/candidates/${c.id}/cv?inline=1`,
        c.cv_filename || `${c.candidate_code}-cv.pdf`,
      );
      const url = URL.createObjectURL(blob);
      const isPdf = mime.toLowerCase().includes('pdf') || filename.toLowerCase().endsWith('.pdf');
      setPreviewState({
        open: true,
        candidateId: c.id,
        title: `${c.full_name} (${c.candidate_code})`,
        filename,
        url,
        isPdf,
        loading: false,
        error: null,
      });
    } catch (err) {
      setPreviewState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Gagal memuat pratinjau CV.',
      }));
    }
  };

  const openCreateDrawer = () => {
    setEditingCandidate(null);
    setForm({
      requisition_id: '',
      full_name: '',
      email: '',
      phone: '',
      position_of_interest: '',
      education: 'S1',
      experience: '',
      source: '',
      hr_notes: '',
      status: 'Register',
    });
    setCvFile(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (c: CandidateItem) => {
    setEditingCandidate(c);
    setForm({
      requisition_id: c.requisition_id ? String(c.requisition_id) : '',
      full_name: c.full_name || '',
      email: c.email || '',
      phone: c.phone || '',
      position_of_interest: c.position_of_interest || '',
      education: c.education || 'S1',
      experience: c.experience || '',
      source: c.source || '',
      hr_notes: c.hr_notes || '',
      status: c.status || 'Registered',
    });
    setCvFile(null);
    setDrawerOpen(true);
  };

  const openRequisitionDrawer = () => {
    const defaultBranch = branches[0]?.id ? String(branches[0].id) : '';
    const defaultDept = departments.find((d) => String(d.branch_id) === defaultBranch)?.id ?? departments[0]?.id ?? '';
    const defaultPos = positions[0];
    setReqForm({
      branch_id: defaultBranch,
      department_id: defaultDept ? String(defaultDept) : '',
      position_id: defaultPos?.id ? String(defaultPos.id) : '',
      position_title: defaultPos?.title || '',
      headcount_needed: '1',
      reason: '',
    });
    setReqDrawerOpen(true);
  };

  const handleCreateRequisition = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<any>('/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          branch_id: Number(reqForm.branch_id),
          department_id: Number(reqForm.department_id),
          position_id: reqForm.position_id ? Number(reqForm.position_id) : null,
          position_title: reqForm.position_title.trim(),
          headcount_needed: Number(reqForm.headcount_needed || 1),
          reason: reqForm.reason.trim() || null,
        }),
      });
      setReqDrawerOpen(false);
      showToast(`Requisition "${res.data.position_title}" (${res.data.headcount_needed} kebutuhan) berhasil dibuka.`, 'success');
      await loadRequisitions();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuka requisition posisi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const hasUnsafeOrPhishingText = (value: string) =>
    /(<\s*\/?\s*[a-zA-Z!/?][^>]*>|<\?php|\?>|javascript:|vbscript:|data\s*:\s*text\/html|on(?:error|load|click|mouseover|focus|submit|input)\s*=|https?:\/\/|ftp:\/\/|\bwww\.[a-z0-9-]+\.|^[=@]|^[+-]\s*[a-zA-Z_])/i.test(value.trim());

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const requiredText: [string, string][] = [
      ['Full Name', form.full_name],
      ['Email', form.email],
      ['Phone', form.phone],
      ['Position of Interest', form.position_of_interest],
      ['Education', form.education],
      ['Experience', form.experience],
      ['HR Notes', form.hr_notes],
    ];
    for (const [label, val] of requiredText) {
      if (!val.trim()) {
        showToast(`${label} wajib diisi dan tidak boleh kosong.`, 'error');
        return;
      }
      if (hasUnsafeOrPhishingText(val)) {
        showToast(`${label} mengandung HTML, kode, formula, atau tautan phishing yang diblokir.`, 'error');
        return;
      }
    }
    if (form.source.trim() && hasUnsafeOrPhishingText(form.source)) {
      showToast('Source mengandung konten yang tidak aman.', 'error');
      return;
    }
    if (!/^\+?[0-9][0-9\s().-]{6,24}$/.test(form.phone.trim())) {
      showToast('Format Phone harus nomor telepon valid (7-25 digit).', 'error');
      return;
    }
    if (cvFile) {
      const headerText = new TextDecoder().decode(await cvFile.slice(0, 1024).arrayBuffer());
      if (!headerText.trimStart().startsWith('%PDF-') || /(<!doctype|<html|<script|<iframe|<\?php)/i.test(headerText)) {
        showToast('File CV ditolak: wajib file PDF asli yang aman.', 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (editingCandidate) {
        const res = await apiRequest<CandidateItem>(`/candidates/${editingCandidate.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            requisition_id: form.requisition_id ? Number(form.requisition_id) : null,
            full_name: form.full_name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            position_of_interest: form.position_of_interest.trim(),
            education: form.education.trim(),
            experience: form.experience.trim(),
            source: form.source.trim() || null,
            hr_notes: form.hr_notes.trim(),
            status: form.status,
          }),
        });
        if (cvFile) {
          await uploadCandidateCvFile(editingCandidate.id, cvFile);
        }
        setDrawerOpen(false);
        showToast(`Data ${res.data.full_name} (${res.data.candidate_code}) berhasil diperbarui.`, 'success');
        await Promise.all([loadCandidates(page), loadRequisitions()]);
      } else {
        let createdCandidate: CandidateItem;
        if (cvFile && cvFile.size <= DIRECT_CV_LIMIT) {
          const body = new FormData();
          if (form.requisition_id) body.append('requisition_id', form.requisition_id);
          body.append('full_name', form.full_name.trim());
          body.append('email', form.email.trim());
          if (form.phone.trim()) body.append('phone', form.phone.trim());
          if (form.position_of_interest.trim()) body.append('position_of_interest', form.position_of_interest.trim());
          body.append('education', form.education.trim() || '-');
          if (form.experience.trim()) body.append('experience', form.experience.trim());
          if (form.source.trim()) body.append('source', form.source.trim());
          body.append('cv_file', cvFile);
          if (form.hr_notes.trim()) body.append('hr_notes', form.hr_notes.trim());
          const res = await apiRequest<CandidateItem>('/candidates', { method: 'POST', body });
          createdCandidate = res.data;
        } else {
          const res = await apiRequest<CandidateItem>('/candidates', {
            method: 'POST',
            body: JSON.stringify({
              requisition_id: form.requisition_id ? Number(form.requisition_id) : null,
              full_name: form.full_name.trim(),
              email: form.email.trim(),
              phone: form.phone.trim() || null,
              position_of_interest: form.position_of_interest.trim() || null,
              education: form.education.trim() || '-',
              experience: form.experience.trim() || null,
              source: form.source.trim() || null,
              hr_notes: form.hr_notes.trim() || null,
            }),
          });
          createdCandidate = res.data;
          if (cvFile) {
            await uploadCandidateCvFile(createdCandidate.id, cvFile);
          }
        }
        setDrawerOpen(false);
        showToast(`Talenta ${createdCandidate.full_name} (${createdCandidate.candidate_code}) berhasil didaftarkan.`, 'success');
        setPage(1);
        await Promise.all([loadCandidates(1), loadRequisitions()]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data kandidat.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openProcessDrawer = (c: CandidateItem) => {
    setProcessCandidate(c);
    setProcessNotes(c.hr_notes || '');
  };

  const handleAdvanceStage = async (candidate: CandidateItem, targetStatus?: string, notes?: string) => {
    setSubmitting(true);
    try {
      const payload: Record<string, string> = {};
      if (targetStatus) payload.status = targetStatus;
      if (notes && notes.trim()) payload.hr_notes = notes.trim();
      const res = await apiRequest<CandidateItem>(`/candidates/${candidate.id}/advance`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setProcessCandidate((prev) => (prev?.id === candidate.id ? res.data : prev));
      if (res.data.status === 'Hired' && res.data.hired_employee?.employee_number) {
        showToast(
          `${res.data.full_name} disetujui (Hired) & otomatis menjadi karyawan ${res.data.hired_employee.employee_number}.`,
          'success',
        );
      } else {
        showToast(`${res.data.full_name} (${res.data.candidate_code}) berlanjut ke tahap ${res.data.status}.`, 'success');
      }
      await Promise.all([loadCandidates(page), loadRequisitions()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses tahapan kandidat.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCandidateCv = async (candidateId: number) => {
    setSubmitting(true);
    try {
      await apiRequest(`/candidates/${candidateId}/cv`, { method: 'DELETE' });
      showToast('Dokumen CV berhasil dihapus.', 'success');
      if (editingCandidate?.id === candidateId) {
        setEditingCandidate((prev) => (prev ? { ...prev, cv_filename: null, has_cv_file: false } : prev));
      }
      await loadCandidates(page);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menghapus CV.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setImportError(null);
    if (!excelFile) {
      showToast('Pilih file Excel (.xlsx) terlebih dahulu.', 'error');
      return;
    }
    if (!excelFile.name.toLowerCase().endsWith('.xlsx')) {
      showToast('Hanya file Excel (.xlsx) yang diperbolehkan.', 'error');
      return;
    }
    const zipSig = new Uint8Array(await excelFile.slice(0, 4).arrayBuffer());
    if (zipSig.length < 4 || zipSig[0] !== 0x50 || zipSig[1] !== 0x4b) {
      const msg = 'File ditolak: harus berupa workbook Excel (.xlsx) asli yang valid.';
      setImportError(msg);
      showToast(msg, 'error');
      return;
    }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append('file', excelFile);
      const res = await apiRequest<{
        imported_count: number;
        failed_count: number;
        errors: { row: number; message: string }[];
      }>('/candidates/import', { method: 'POST', body });
      setImportSummary(res.data);
      setExcelFile(null);
      showToast(
        `Impor selesai: ${res.data.imported_count} kandidat tersimpan.`,
        'success',
      );
      setPage(1);
      await Promise.all([loadCandidates(1), loadRequisitions()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengimpor file Excel.';
      setImportError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadAuthenticatedFile('/candidates/template', 'template-impor-kandidat.xlsx');
      showToast('Template Excel (.xlsx) berhasil diunduh.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh template.', 'error');
    }
  };

  const handleExportExcel = async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      await downloadAuthenticatedFile(`/candidates/export${query}`, 'kandidat-talenta.csv');
      showToast('Data kandidat berhasil diekspor ke Excel (CSV).', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengekspor data kandidat.', 'error');
    }
  };

  const colCount = 6 + (meta.can_view_registrar ? 1 : 0) + (allTenantsMode ? 1 : 0) + (canManage ? 1 : 0);
  const openRequisitions = requisitions.filter((r) => r.status === 'open');
  const remainingTotal = requisitions.reduce(
    (s, r) => s + Number(r.remaining_needed ?? Math.max(0, Number(r.headcount_needed || 0) - Number(r.hired_count || 0))),
    0,
  );
  const filteredDepartments = reqForm.branch_id
    ? departments.filter((d) => !d.branch_id || String(d.branch_id) === reqForm.branch_id)
    : departments;

  return (
    <div>
      <PageHeader
        title="Rekrutmen & Talenta"
        subtitle="Pendataan kandidat talenta, unggah & pratinjau CV, impor/ekspor Excel terstandar, dan requisition tenaga kerja."
        actions={
          <div className="flex flex-wrap gap-2">
            {activeTab === 'candidates' ? (
              <>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">description</span>
                  Template Excel
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Export Excel (Text)
                </button>
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => { setImportSummary(null); setImportError(null); setExcelFile(null); setImportOpen(true); }}
                      className="px-3 py-2 rounded-lg border border-light-secondary text-light-secondary bg-white text-xs font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">upload_file</span>
                      Import Excel
                    </button>
                    <button
                      type="button"
                      onClick={openCreateDrawer}
                      className="px-3 py-2 rounded-lg bg-light-primary text-white text-xs font-semibold hover:opacity-95 inline-flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">person_add</span>
                      Tambah Talenta
                    </button>
                  </>
                )}
              </>
            ) : (
              canManage && (
                <button
                  type="button"
                  onClick={openRequisitionDrawer}
                  className="px-3 py-2 rounded-lg bg-light-primary text-white text-xs font-semibold hover:opacity-95 inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">post_add</span>
                  Buat Requisition
                </button>
              )
            )}
          </div>
        }
      />

      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Talenta" value={meta.total} tone="success" />
        <KpiCard label="Ditampilkan" value={candidates.length} />
        <KpiCard label="Requisition Terbuka" value={openRequisitions.length} />
        <KpiCard label="Sisa Kebutuhan SDM" value={remainingTotal} tone="cyan" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('candidates')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
              activeTab === 'candidates'
                ? 'bg-light-primary text-white'
                : 'border border-light-outline-variant bg-white text-light-on-surface'
            }`}
          >
            Daftar Talenta ({meta.total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requisitions')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
              activeTab === 'requisitions'
                ? 'bg-light-primary text-white'
                : 'border border-light-outline-variant bg-white text-light-on-surface'
            }`}
          >
            Requisition Posisi ({requisitions.length})
          </button>
        </div>

        {activeTab === 'candidates' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Cari ID, nama, email, posisi..."
              className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs w-56"
            />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs"
            >
              <option value="">Semua Status</option>
              <option value="Register">Register</option>
              <option value="HR Interview">HR Interview</option>
              <option value="Technical Test">Technical Test</option>
              <option value="User Interview">User Interview</option>
              <option value="Approval">Approval</option>
              <option value="Hired">Hired</option>
              <option value="Rejected">Rejected</option>
              <option value="Registered">Registered (Legacy)</option>
              <option value="interview">interview (Legacy)</option>
            </select>
          </div>
        )}
      </div>

      {activeTab === 'candidates' ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr>
                  <th className="px-4 py-3">Candidate ID</th>
                  <th className="px-4 py-3">Kandidat &amp; Kontak</th>
                  <th className="px-4 py-3">Posisi &amp; Pengalaman</th>
                  <th className="px-4 py-3">Pendidikan &amp; Catatan</th>
                  <th className="px-4 py-3">Dokumen CV</th>
                  {meta.can_view_registrar && <th className="px-4 py-3">Pendaftar (Admin)</th>}
                  {allTenantsMode && <th className="px-4 py-3">PT</th>}
                  <th className="px-4 py-3">Status</th>
                  {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {loading && candidates.length === 0 && (
                  <tr>
                    <td colSpan={colCount} className="px-4 py-8 text-center text-xs text-light-on-surface-variant">
                      Memuat daftar talenta...
                    </td>
                  </tr>
                )}
                {!loading && candidates.length === 0 && (
                  <tr>
                    <td colSpan={colCount} className="px-4 py-8 text-center text-xs text-light-on-surface-variant">
                      Belum ada data kandidat untuk filter ini.
                    </td>
                  </tr>
                )}
                {candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-light-surface-container-low/40 align-top">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{c.candidate_code}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-light-on-surface">{c.full_name}</div>
                      <div className="text-xs text-light-on-surface-variant">{c.email}</div>
                      {c.phone && <div className="text-xs text-light-on-surface-variant">{c.phone}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium">{c.position_of_interest || '-'}</div>
                      {c.experience && <div className="text-xs text-light-on-surface-variant mt-0.5">{c.experience}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs max-w-[220px]">
                      <div className="font-medium">{c.education}</div>
                      {c.hr_notes && <div className="text-light-on-surface-variant mt-0.5 line-clamp-2">{c.hr_notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.has_cv_file ? (
                        <div className="space-y-1">
                          <div className="font-medium text-light-on-surface truncate max-w-[160px]" title={c.cv_filename || ''}>
                            {c.cv_filename || 'cv-kandidat.pdf'}
                          </div>
                          <button
                            type="button"
                            onClick={() => openCandidateCvPreview(c)}
                            className="px-2.5 py-0.5 rounded border border-light-secondary text-light-secondary font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[13px]">visibility</span>
                            Preview
                          </button>
                        </div>
                      ) : (
                        <span className="text-light-on-surface-variant">-</span>
                      )}
                    </td>
                    {meta.can_view_registrar && (
                      <td className="px-4 py-3 text-xs text-light-on-surface-variant">
                        <div className="font-medium text-light-on-surface">{c.registered_by || 'Sistem'}</div>
                        <div>{c.registered_at ? String(c.registered_at).slice(0, 10) : '-'}</div>
                      </td>
                    )}
                    {allTenantsMode && (
                      <td className="px-4 py-3 text-xs font-mono">{c.tenant?.code || `#${c.tenant_id}`}</td>
                    )}
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                      {c.hired_employee?.employee_number && (
                        <div className="mt-1 text-[11px] font-mono text-light-success font-semibold">
                          EMP: {c.hired_employee.employee_number}
                        </div>
                      )}
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <IconButton
                            icon="account_tree"
                            label="Alur Proses Rekrutmen"
                            tooltipPosition="left"
                            onClick={() => openProcessDrawer(c)}
                            className="border-light-secondary text-light-secondary"
                          />
                          <IconButton
                            icon="edit"
                            label="Edit Data Kandidat"
                            tooltipPosition="left"
                            onClick={() => openEditDrawer(c)}
                            className="border-light-outline-variant text-light-on-surface"
                          />
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-light-on-surface-variant">
              Halaman {meta.page} dari {meta.last_page} · Total {meta.total} kandidat
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={meta.page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-white font-semibold disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.last_page || loading}
                onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-white font-semibold disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr>
                <th className="px-4 py-3">Posisi</th>
                <th className="px-4 py-3">Cabang & Departemen</th>
                <th className="px-4 py-3">Kebutuhan</th>
                <th className="px-4 py-3">Pelamar</th>
                <th className="px-4 py-3">Terisi / Sisa</th>
                <th className="px-4 py-3">Tahap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {requisitions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-light-on-surface-variant text-sm">
                    Belum ada requisition posisi terbuka. Klik <span className="font-semibold text-light-primary">Buat Requisition</span> untuk membuka kebutuhan posisi baru.
                  </td>
                </tr>
              ) : (
                requisitions.map((r) => {
                  const applicants = r.applicants_count ?? r.candidates_count ?? 0;
                  const hired = r.hired_count ?? 0;
                  const remaining = r.remaining_needed ?? Math.max(0, Number(r.headcount_needed || 0) - Number(hired));
                  return (
                    <tr key={r.id} className="hover:bg-light-surface-container-low/50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-light-on-surface">{r.position_title}</div>
                        {r.reason && <div className="text-xs text-light-on-surface-variant">{r.reason}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs">{r.branch?.name || '-'} · {r.department?.name || '-'}</td>
                      <td className="px-4 py-3 tabular-nums font-medium">{r.headcount_needed}</td>
                      <td className="px-4 py-3 tabular-nums">{applicants}</td>
                      <td className="px-4 py-3 tabular-nums text-xs">
                        <span className="font-semibold text-light-success">{hired} Hired</span>
                        <span className="text-light-on-surface-variant"> · Sisa {remaining}</span>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={r.stage} /></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        title={editingCandidate ? 'Edit Data Talenta' : 'Tambah Talenta Rekrutmen'}
        subtitle={activeTenant ? `PT: ${activeTenant.name}` : 'Rekrutmen & Talenta'}
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleFormSubmit} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">Candidate ID (Otomatis)</label>
            <input
              type="text"
              disabled
              value={editingCandidate ? editingCandidate.candidate_code : meta.next_candidate_code}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container text-xs text-light-on-surface-variant font-mono cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
              placeholder="Nama lengkap kandidat"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="kandidat@email.com"
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Requisition Posisi Terbuka (Opsional)</label>
            <select
              value={form.requisition_id}
              onChange={(e) => {
                const nextId = e.target.value;
                const selected = requisitions.find((r) => String(r.id) === nextId);
                setForm((f) => ({
                  ...f,
                  requisition_id: nextId,
                  position_of_interest: selected ? selected.position_title : f.position_of_interest,
                }));
              }}
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm bg-white"
            >
              <option value="">-- Tidak ditautkan / Isi manual posisi --</option>
              {openRequisitions.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.position_title} ({r.branch?.name || '-'} · Sisa {r.remaining_needed ?? r.headcount_needed})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Position of Interest *</label>
            <input
              type="text"
              required
              value={form.position_of_interest}
              onChange={(e) => setForm((f) => ({ ...f, position_of_interest: e.target.value }))}
              placeholder="Contoh: Store Supervisor / Finance Analyst"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Education *</label>
              <input
                type="text"
                required
                value={form.education}
                onChange={(e) => setForm((f) => ({ ...f, education: e.target.value }))}
                placeholder="SMA / D3 / S1 / S2"
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Source (Opsional)</label>
              <input
                type="text"
                list="candidate-sources"
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                placeholder="LinkedIn / JobStreet / Referral"
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
              <datalist id="candidate-sources">
                <option value="LinkedIn" />
                <option value="JobStreet" />
                <option value="Glints" />
                <option value="Referral" />
                <option value="Portal Karir" />
                <option value="Walk-in" />
              </datalist>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Experience *</label>
            <input
              type="text"
              required
              value={form.experience}
              onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value }))}
              placeholder="Contoh: 3 tahun Operasional Ritel"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">CV Dokumen (Hanya PDF · Maks. 1 File, 5 MB)</label>
            <FileDropzone
              accept=".pdf"
              file={cvFile}
              existingFilename={editingCandidate?.has_cv_file ? (editingCandidate.cv_filename || 'cv-kandidat.pdf') : null}
              onSelect={(picked) => setCvFile(picked)}
              onPreview={() => {
                if (cvFile) openLocalFilePreview(cvFile);
                else if (editingCandidate) openCandidateCvPreview(editingCandidate);
              }}
              onDelete={() => {
                if (cvFile) {
                  setCvFile(null);
                } else if (editingCandidate) {
                  handleDeleteCandidateCv(editingCandidate.id);
                }
              }}
              onError={(msg) => showToast(msg, 'error')}
              promptText="Klik di tengah kotak ini untuk upload CV (PDF)"
              hintText="Hanya format PDF · Maksimal 1 file (5 MB)"
              disabled={submitting}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">HR Notes *</label>
            <textarea
              rows={2}
              required
              value={form.hr_notes}
              onChange={(e) => setForm((f) => ({ ...f, hr_notes: e.target.value }))}
              placeholder="Catatan hasil screening awal HR"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>
          {editingCandidate && (
            <div>
              <label className="block text-xs font-semibold mb-1">Status Tahapan *</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm bg-white"
              >
                <option value="Register">Register</option>
                <option value="HR Interview">HR Interview</option>
                <option value="Technical Test">Technical Test</option>
                <option value="User Interview">User Interview</option>
                <option value="Approval">Approval</option>
                <option value="Hired">Hired</option>
                <option value="Rejected">Rejected</option>
                {['Registered', 'Active', 'interview'].includes(editingCandidate.status) && (
                  <option value={editingCandidate.status}>{editingCandidate.status} (Legacy)</option>
                )}
              </select>
            </div>
          )}
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {submitting ? 'Menyimpan...' : editingCandidate ? 'Simpan Perubahan' : 'Simpan Talenta'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      <SlideDrawer
        open={importOpen}
        title="Import Talenta dari Excel"
        subtitle={activeTenant ? `Target PT: ${activeTenant.name}` : 'Impor Massal'}
        onClose={() => setImportOpen(false)}
      >
        <form onSubmit={handleImportSubmit} className="space-y-4 text-sm">
          <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs space-y-2">
            <div className="font-semibold text-light-on-surface">Gunakan Template Resmi agar Kolom 100% Sesuai:</div>
            <p className="text-light-on-surface-variant">
              Urutan kolom template: Full Name, Email, Phone, Position of Interest, Education, Experience, HR Notes. (Candidate ID berurutan, Status Register, serta akun pendaftar dibuat otomatis oleh sistem.)
            </p>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 rounded bg-white border border-light-outline-variant font-semibold inline-flex items-center gap-1.5 hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[15px]">description</span>
              Download Template (.xlsx)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">File Excel (.xlsx) · Maks. 1 File, 5 MB</label>
            <FileDropzone
              accept=".xlsx"
              file={excelFile}
              onSelect={(picked) => { setImportError(null); setExcelFile(picked); }}
              onDelete={() => setExcelFile(null)}
              onError={(msg) => { setImportError(msg); showToast(msg, 'error'); }}
              promptText="Klik di tengah kotak ini untuk upload file Excel (.xlsx)"
              hintText="Hanya format Excel (.xlsx) · Isi wajib lengkap tanpa HTML/phishing · Maks. 1 file (5 MB)"
              disabled={submitting}
            />
          </div>

          {importError && (
            <div className="p-3 rounded-lg border border-light-error/40 bg-light-error-container text-light-error text-xs font-medium">
              {importError}
            </div>
          )}

          {importSummary && (
            <div className="p-3 rounded-lg border border-light-outline-variant bg-white text-xs space-y-1.5">
              <div className="font-semibold">
                Tersimpan: {importSummary.imported_count} · Gagal: {importSummary.failed_count}
              </div>
              {importSummary.errors.map((er, idx) => (
                <div key={idx} className="text-light-error">Baris {er.row}: {er.message}</div>
              ))}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setImportOpen(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Tutup
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {submitting ? 'Mengimpor...' : 'Upload & Simpan'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {previewState.open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="w-full max-w-3xl bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-light-cyan uppercase">Preview Dokumen CV</div>
                <div className="text-sm font-semibold text-light-on-surface truncate">
                  {previewState.title} · {previewState.filename}
                </div>
              </div>
              <button
                type="button"
                onClick={closePreview}
                className="w-8 h-8 rounded border border-light-outline-variant inline-flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-4 flex-1 overflow-auto bg-light-surface-container-low/50">
              {previewState.loading && (
                <div className="py-16 text-center text-sm text-light-on-surface-variant">Memuat dokumen CV...</div>
              )}
              {!previewState.loading && previewState.error && (
                <div className="py-12 text-center text-sm text-light-error">{previewState.error}</div>
              )}
              {!previewState.loading && !previewState.error && previewState.url && previewState.isPdf && (
                <iframe
                  title="Preview Dokumen CV"
                  src={previewState.url}
                  className="w-full h-[65vh] rounded border border-light-outline-variant bg-white"
                />
              )}
              {!previewState.loading && !previewState.error && previewState.url && !previewState.isPdf && (
                <div className="py-12 text-center space-y-3">
                  <span className="material-symbols-outlined text-[40px] text-light-secondary">description</span>
                  <div className="text-sm font-semibold text-light-on-surface">{previewState.filename}</div>
                  <p className="text-xs text-light-on-surface-variant">
                    Format DOC/DOCX tidak dapat dirender langsung di browser. Silakan unduh untuk membuka di Microsoft Word.
                  </p>
                  <a
                    href={previewState.url}
                    download={previewState.filename}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-xs font-semibold"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span>
                    Unduh {previewState.filename}
                  </a>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-light-outline-variant bg-white flex flex-wrap items-center justify-end gap-2">
              {previewState.candidateId && (
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(`/candidates/${previewState.candidateId}/cv`, previewState.filename)}
                  className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold"
                >
                  Unduh
                </button>
              )}
              <button
                type="button"
                onClick={closePreview}
                className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <SlideDrawer
        open={Boolean(processCandidate)}
        title={processCandidate ? `Alur Rekrutmen · ${processCandidate.full_name}` : 'Alur Rekrutmen'}
        subtitle={processCandidate ? `${processCandidate.candidate_code} · Tahap: ${processCandidate.status}` : undefined}
        onClose={() => setProcessCandidate(null)}
      >
        {processCandidate && (
          <div className="space-y-4 text-sm">
            <div className="space-y-2.5">
              {RECRUITMENT_STAGES.map((stage, idx) => {
                const currentNorm = normalizeStage(processCandidate.status);
                const isDecision = stage.key === 'Hired / Rejected';
                const currentIdx = ['Hired', 'Rejected'].includes(currentNorm)
                  ? 5
                  : RECRUITMENT_STAGES.findIndex((s) => s.key === currentNorm);
                const isCompleted = idx < currentIdx || (isDecision && ['Hired', 'Rejected'].includes(currentNorm));
                const isCurrent = idx === currentIdx && !['Hired', 'Rejected'].includes(currentNorm);

                return (
                  <div
                    key={stage.key}
                    className={`p-3 rounded-lg border text-xs ${
                      isCurrent
                        ? 'border-light-primary bg-light-surface-container-low'
                        : isCompleted
                          ? 'border-light-success/40 bg-light-success-container/30'
                          : 'border-light-outline-variant bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-light-on-surface">{stage.label}</span>
                      {isCurrent && <StatusBadge status={processCandidate.status} />}
                      {isCompleted && !isCurrent && (
                        <span className="text-[11px] font-semibold text-light-success">
                          {isDecision ? processCandidate.status : 'Selesai'}
                        </span>
                      )}
                    </div>
                    <p className="text-light-on-surface-variant mt-1">{stage.desc}</p>
                  </div>
                );
              })}
            </div>

            {!['Hired', 'Rejected'].includes(normalizeStage(processCandidate.status)) && (
              <div className="space-y-3 pt-2 border-t border-light-outline-variant">
                <div>
                  <label className="block text-xs font-semibold mb-1">Catatan Tahapan (Opsional)</label>
                  <textarea
                    rows={2}
                    value={processNotes}
                    onChange={(e) => setProcessNotes(e.target.value)}
                    placeholder="Tambahkan hasil evaluasi tahap ini"
                    className="w-full px-3 py-2 rounded border border-light-outline-variant text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {normalizeStage(processCandidate.status) === 'Approval' ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleAdvanceStage(processCandidate, 'Hired', processNotes)}
                        className="px-3.5 py-2 rounded bg-light-success text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Setujui & Jadikan Karyawan (Hired)
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleAdvanceStage(processCandidate, 'Rejected', processNotes)}
                        className="px-3.5 py-2 rounded bg-light-error text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Tolak (Rejected)
                      </button>
                    </>
                  ) : (
                    <>
                      {getNextStage(processCandidate.status) && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleAdvanceStage(processCandidate, getNextStage(processCandidate.status)!, processNotes)}
                          className="px-3.5 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Lanjut ke {getNextStage(processCandidate.status)}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleAdvanceStage(processCandidate, 'Rejected', processNotes)}
                        className="px-3.5 py-2 rounded border border-light-error/50 text-light-error text-xs font-semibold hover:bg-light-error-container disabled:opacity-50"
                      >
                        Tolak (Rejected)
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </SlideDrawer>

      <SlideDrawer
        open={reqDrawerOpen}
        onClose={() => setReqDrawerOpen(false)}
        title="Buat Requisition Posisi"
      >
        <form onSubmit={handleCreateRequisition} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cabang *</label>
              <select
                required
                value={reqForm.branch_id}
                onChange={(e) => {
                  const bId = e.target.value;
                  const firstDept = departments.find((d) => !d.branch_id || String(d.branch_id) === bId)?.id ?? '';
                  setReqForm((f) => ({ ...f, branch_id: bId, department_id: firstDept ? String(firstDept) : f.department_id }));
                }}
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm bg-white"
              >
                <option value="">-- Pilih Cabang --</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Departemen *</label>
              <select
                required
                value={reqForm.department_id}
                onChange={(e) => setReqForm((f) => ({ ...f, department_id: e.target.value }))}
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm bg-white"
              >
                <option value="">-- Pilih Departemen --</option>
                {filteredDepartments.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Referensi Jabatan</label>
              <select
                value={reqForm.position_id}
                onChange={(e) => {
                  const pId = e.target.value;
                  const selected = positions.find((p) => String(p.id) === pId);
                  setReqForm((f) => ({
                    ...f,
                    position_id: pId,
                    position_title: selected ? selected.title : f.position_title,
                  }));
                }}
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm bg-white"
              >
                <option value="">-- Posisi Custom --</option>
                {positions.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Judul Posisi *</label>
              <input
                type="text"
                required
                value={reqForm.position_title}
                onChange={(e) => setReqForm((f) => ({ ...f, position_title: e.target.value }))}
                placeholder="Contoh: Store Supervisor"
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Kebutuhan Headcount *</label>
            <input
              type="number"
              min={1}
              max={500}
              required
              value={reqForm.headcount_needed}
              onChange={(e) => setReqForm((f) => ({ ...f, headcount_needed: e.target.value }))}
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Alasan Pembukaan Posisi (Opsional)</label>
            <textarea
              rows={2}
              value={reqForm.reason}
              onChange={(e) => setReqForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Contoh: Penggantian staf resign atau ekspansi shift"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReqDrawerOpen(false)}
              className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Requisition'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
}

export function TrainingPage() {
  const { scopeKey } = useAuth();
  const [courses, setCourses] = useState<any[]>([]);
  useEffect(() => {
    apiRequest<any[]>('/trainings').then((r) => setCourses(r.data));
  }, [scopeKey]);

  return (
    <div>
      <PageHeader title="Pelatihan & Kompetensi" subtitle="Program sertifikasi wajib dan kesiapan kompetensi." />
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">Program</th><th className="px-4 py-3">Kategori</th><th className="px-4 py-3">Peserta</th><th className="px-4 py-3">Penyelesaian</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {courses.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium">{c.title}</td>
                <td className="px-4 py-3 text-xs">{c.category} {c.mandatory ? '(Wajib)' : ''}</td>
                <td className="px-4 py-3 tabular-nums">{c.enrolled_count}</td>
                <td className="px-4 py-3 tabular-nums font-semibold">{c.completion_rate}%</td>
                <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
