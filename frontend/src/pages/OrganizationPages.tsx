import { useEffect, useState, type FormEvent } from 'react';
import { KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadAuthenticatedFile, formatIdr } from '../lib/api';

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
  const [positions, setPositions] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ code: '', title: '', job_family: 'Operasional', job_level: 'L4', headcount_target: '2', base_salary_min: '8000000', base_salary_max: '12000000' });
  const [error, setError] = useState<string | null>(null);

  const load = () => apiRequest<any[]>('/positions').then((r) => setPositions(r.data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [scopeKey]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat posisi.');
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
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
  candidate_code: string;
  full_name: string;
  email: string;
  phone?: string | null;
  position_of_interest?: string | null;
  education: string;
  experience?: string | null;
  source?: string | null;
  cv_filename?: string | null;
  has_cv_file?: boolean;
  hr_notes?: string | null;
  registered_by?: string | null;
  registered_at?: string | null;
  status: string;
}

export function RecruitmentPage() {
  const { scopeKey, allTenantsMode, activeTenant, user, hasPermission } = useAuth();
  const canManage = hasPermission('hr.recruitment.manage');
  const todayStr = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState<'candidates' | 'requisitions'>('candidates');
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [meta, setMeta] = useState<{ page: number; per_page: number; total: number; last_page: number }>({
    page: 1,
    per_page: 10,
    total: 0,
    last_page: 1,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    position_of_interest: '',
    education: 'S1',
    experience: '',
    source: 'LinkedIn',
    cv_filename: '',
    hr_notes: '',
    registered_by: user?.name || '',
    registered_at: todayStr,
    status: 'Registered',
  });
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importSummary, setImportSummary] = useState<{
    imported_count: number;
    failed_count: number;
    errors: { row: number; message: string }[];
  } | null>(null);

  useEffect(() => {
    setPage(1);
  }, [scopeKey]);

  useEffect(() => {
    apiRequest<any[]>('/requisitions').then((r) => setRequisitions(r.data)).catch(() => {});
  }, [scopeKey]);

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
      });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal memuat daftar kandidat.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCandidates(page);
  }, [scopeKey, page, search, statusFilter]);

  const openCreateDrawer = () => {
    setFeedback(null);
    setForm({
      full_name: '',
      email: '',
      phone: '',
      position_of_interest: '',
      education: 'S1',
      experience: '',
      source: 'LinkedIn',
      cv_filename: '',
      hr_notes: '',
      registered_by: user?.name || '',
      registered_at: new Date().toISOString().slice(0, 10),
      status: 'Registered',
    });
    setCvFile(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const body = new FormData();
      body.append('full_name', form.full_name.trim());
      body.append('email', form.email.trim());
      if (form.phone.trim()) body.append('phone', form.phone.trim());
      if (form.position_of_interest.trim()) body.append('position_of_interest', form.position_of_interest.trim());
      body.append('education', form.education.trim() || '-');
      if (form.experience.trim()) body.append('experience', form.experience.trim());
      if (form.source.trim()) body.append('source', form.source.trim());
      if (form.cv_filename.trim()) body.append('cv_filename', form.cv_filename.trim());
      if (cvFile) body.append('cv_file', cvFile);
      if (form.hr_notes.trim()) body.append('hr_notes', form.hr_notes.trim());
      if (form.registered_by.trim()) body.append('registered_by', form.registered_by.trim());
      if (form.registered_at) body.append('registered_at', form.registered_at);
      body.append('status', form.status);

      const res = await apiRequest<CandidateItem>('/candidates', { method: 'POST', body });
      setCreateOpen(false);
      setFeedback({
        tone: 'success',
        text: `Talenta ${res.data.full_name} (${res.data.candidate_code}) berhasil didaftarkan.`,
      });
      setPage(1);
      await loadCandidates(1);
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menyimpan data kandidat.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!excelFile) {
      setFeedback({ tone: 'error', text: 'Pilih file Excel (.xlsx) atau CSV terlebih dahulu.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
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
      setFeedback({
        tone: 'success',
        text: `Impor selesai: ${res.data.imported_count} kandidat tersimpan${res.data.failed_count > 0 ? `, ${res.data.failed_count} baris dilewati` : ''}.`,
      });
      setPage(1);
      await loadCandidates(1);
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengimpor file Excel.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setFeedback(null);
    try {
      await downloadAuthenticatedFile('/candidates/template', 'template-impor-kandidat.xlsx');
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengunduh template.' });
    }
  };

  const handleExportExcel = async () => {
    setFeedback(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      await downloadAuthenticatedFile(`/candidates/export${query}`, 'kandidat-talenta.csv');
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengekspor data kandidat.' });
    }
  };

  return (
    <div>
      <PageHeader
        title="Rekrutmen & Talenta"
        subtitle="Pendataan kandidat talenta, impor/ekspor Excel terstandar, dan requisition tenaga kerja."
        actions={
          <div className="flex flex-wrap gap-2">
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
                  onClick={() => { setImportSummary(null); setExcelFile(null); setImportOpen(true); }}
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
          </div>
        }
      />

      {feedback && (
        <div
          className={`mb-4 rounded-lg px-4 py-3 text-sm border ${
            feedback.tone === 'success'
              ? 'bg-light-success-container text-light-success border-light-success/30'
              : 'bg-light-error-container text-light-error border-light-error/30'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Talenta" value={meta.total} tone="success" />
        <KpiCard label="Ditampilkan" value={candidates.length} hint={`Maks. ${meta.per_page} per halaman`} />
        <KpiCard label="Requisition Aktif" value={requisitions.length} />
        <KpiCard label="Total Kebutuhan" value={requisitions.reduce((s, i) => s + Number(i.headcount_needed || 0), 0)} tone="cyan" />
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
              <option value="Registered">Registered</option>
              <option value="Active">Active</option>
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
                  <th className="px-4 py-3">Pendidikan &amp; Source</th>
                  <th className="px-4 py-3">CV</th>
                  <th className="px-4 py-3">HR Notes &amp; Registrasi</th>
                  {allTenantsMode && <th className="px-4 py-3">PT</th>}
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {loading && candidates.length === 0 && (
                  <tr>
                    <td colSpan={allTenantsMode ? 8 : 7} className="px-4 py-8 text-center text-xs text-light-on-surface-variant">
                      Memuat daftar talenta...
                    </td>
                  </tr>
                )}
                {!loading && candidates.length === 0 && (
                  <tr>
                    <td colSpan={allTenantsMode ? 8 : 7} className="px-4 py-8 text-center text-xs text-light-on-surface-variant">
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
                    <td className="px-4 py-3 text-xs">
                      <div>{c.education}</div>
                      <div className="text-light-on-surface-variant">{c.source || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.has_cv_file ? (
                        <button
                          type="button"
                          onClick={() => downloadAuthenticatedFile(`/candidates/${c.id}/cv`, c.cv_filename || `${c.candidate_code}-cv.pdf`)}
                          className="text-light-secondary font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">attach_file</span>
                          {c.cv_filename || 'Unduh CV'}
                        </button>
                      ) : (
                        <span className="text-light-on-surface-variant">{c.cv_filename || '-'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs max-w-[220px]">
                      {c.hr_notes && <div className="text-light-on-surface line-clamp-2">{c.hr_notes}</div>}
                      <div className="text-light-on-surface-variant mt-0.5">
                        {(c.registered_by || 'Sistem')} · {c.registered_at ? String(c.registered_at).slice(0, 10) : '-'}
                      </div>
                    </td>
                    {allTenantsMode && (
                      <td className="px-4 py-3 text-xs font-mono">{c.tenant?.code || `#${c.tenant_id}`}</td>
                    )}
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-light-on-surface-variant">
              Halaman {meta.page} dari {meta.last_page} · Total {meta.total} kandidat (maks. {meta.per_page} per halaman)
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
              <tr><th className="px-4 py-3">Posisi</th><th className="px-4 py-3">Cabang</th><th className="px-4 py-3">Kebutuhan</th><th className="px-4 py-3">Kandidat</th><th className="px-4 py-3">Tahap</th></tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {requisitions.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">{r.position_title}</td>
                  <td className="px-4 py-3 text-xs">{r.branch?.name} · {r.department?.name}</td>
                  <td className="px-4 py-3 tabular-nums">{r.headcount_needed}</td>
                  <td className="px-4 py-3 tabular-nums">{r.candidates_count}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.stage} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SlideDrawer
        open={createOpen}
        title="Tambah Talenta Rekrutmen"
        subtitle={activeTenant ? `PT: ${activeTenant.name}` : 'Rekrutmen & Talenta'}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">Candidate ID</label>
            <input
              type="text"
              readOnly
              value="Otomatis dibuat sistem (CND-YYYYMMDD-XXXX)"
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs text-light-on-surface-variant font-mono"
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
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Position of Interest</label>
            <input
              type="text"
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
              <label className="block text-xs font-semibold mb-1">Source</label>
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
            <label className="block text-xs font-semibold mb-1">Experience</label>
            <input
              type="text"
              value={form.experience}
              onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value }))}
              placeholder="Contoh: 3 tahun Operasional Ritel"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">CV (Unggah PDF/DOC/DOCX maks. 2 MB atau isi nama/tautan)</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCvFile(f);
                if (f) setForm((prev) => ({ ...prev, cv_filename: f.name }));
              }}
              className="w-full text-xs mb-1.5"
            />
            <input
              type="text"
              value={form.cv_filename}
              onChange={(e) => setForm((f) => ({ ...f, cv_filename: e.target.value }))}
              placeholder="Nama file atau tautan CV (opsional)"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">HR Notes</label>
            <textarea
              rows={2}
              value={form.hr_notes}
              onChange={(e) => setForm((f) => ({ ...f, hr_notes: e.target.value }))}
              placeholder="Catatan hasil screening awal HR"
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Registered By</label>
              <input
                type="text"
                value={form.registered_by}
                onChange={(e) => setForm((f) => ({ ...f, registered_by: e.target.value }))}
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Registered At</label>
              <input
                type="date"
                value={form.registered_at}
                onChange={(e) => setForm((f) => ({ ...f, registered_at: e.target.value }))}
                className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Status *</label>
            <select
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm bg-white"
            >
              <option value="Registered">Registered</option>
              <option value="Active">Active</option>
            </select>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {submitting ? 'Menyimpan...' : 'Simpan Talenta'}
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
              Urutan kolom: Candidate ID (kosongkan untuk otomatis), Full Name, Email, Phone, Position of Interest, Education, Experience, Source, CV, HR Notes, Registered By, Registered At, Status (Registered / Active).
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
            <label className="block text-xs font-semibold mb-1.5">Pilih File Excel (.xlsx) atau CSV (.csv)</label>
            <input
              type="file"
              accept=".xlsx,.csv"
              required
              onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
              className="w-full text-xs"
            />
          </div>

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
