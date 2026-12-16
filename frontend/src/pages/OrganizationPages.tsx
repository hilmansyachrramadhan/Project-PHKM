import { useEffect, useState, type FormEvent } from 'react';
import { KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr } from '../lib/api';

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
  const { activeTenant, hasPermission } = useAuth();
  const [positions, setPositions] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ code: '', title: '', job_family: 'Operasional', job_level: 'L4', headcount_target: '2', base_salary_min: '8000000', base_salary_max: '12000000' });
  const [error, setError] = useState<string | null>(null);

  const load = () => apiRequest<any[]>('/positions').then((r) => setPositions(r.data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [activeTenant?.id]);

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

export function RecruitmentPage() {
  const { activeTenant } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    apiRequest<any[]>('/requisitions').then((r) => setItems(r.data));
  }, [activeTenant?.id]);

  return (
    <div>
      <PageHeader title="Rekrutmen & Talenta" subtitle="Permintaan tenaga kerja aktif dan tahapan seleksi." />
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <KpiCard label="Requisition Aktif" value={items.length} />
        <KpiCard label="Total Kebutuhan" value={items.reduce((s, i) => s + Number(i.headcount_needed || 0), 0)} tone="cyan" />
        <KpiCard label="Total Kandidat" value={items.reduce((s, i) => s + Number(i.candidates_count || 0), 0)} tone="success" />
      </div>
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">Posisi</th><th className="px-4 py-3">Cabang</th><th className="px-4 py-3">Kebutuhan</th><th className="px-4 py-3">Kandidat</th><th className="px-4 py-3">Tahap</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {items.map((r) => (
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
    </div>
  );
}

export function TrainingPage() {
  const { activeTenant } = useAuth();
  const [courses, setCourses] = useState<any[]>([]);
  useEffect(() => {
    apiRequest<any[]>('/trainings').then((r) => setCourses(r.data));
  }, [activeTenant?.id]);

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
