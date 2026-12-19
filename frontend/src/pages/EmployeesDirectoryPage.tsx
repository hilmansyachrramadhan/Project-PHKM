import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KpiCard, LoadingOverlay, LoadingSpinner, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, formatIdr } from '../lib/api';

export interface EmployeeItem {
  id: number;
  employee_number: string;
  full_name: string;
  email: string;
  phone?: string;
  employment_type: string;
  work_pattern: string;
  status: string;
  joined_at: string;
  base_salary?: string;
  branch?: { id: number; name: string; code: string };
  department?: { id: number; name: string };
  position?: { id: number; title: string; job_level: string };
}

export function EmployeesDirectoryPage() {
  const { scopeKey, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [totalEmployees, setTotalEmployees] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [branches, setBranches] = useState<{ id: number; name: string }[]>([]);
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<EmployeeItem | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    employee_number: '',
    full_name: '',
    email: '',
    branch_id: '',
    department_id: '',
    employment_type: 'permanent',
    work_pattern: 'fixed',
    joined_at: '2026-12-16',
    base_salary: '9500000',
  });

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('per_page', '20');
    if (search) params.set('search', search);
    if (branchFilter) params.set('branch_id', branchFilter);
    if (statusFilter) params.set('status', statusFilter);

    try {
      const [empRes, unitRes] = await Promise.all([
        apiRequest<EmployeeItem[]>(`/employees?${params.toString()}`),
        apiRequest<{ branches: { id: number; name: string }[]; departments: { id: number; name: string }[] }>('/organization/units'),
      ]);
      setEmployees(empRes.data);
      setTotalEmployees(Number(empRes.meta?.total ?? empRes.data.length));
      setBranches(unitRes.data.branches);
      setDepartments(unitRes.data.departments);
      if (!form.branch_id && unitRes.data.branches[0]) {
        setForm((f) => ({
          ...f,
          branch_id: String(unitRes.data.branches[0].id),
          department_id: String(unitRes.data.departments[0]?.id || ''),
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data karyawan.');
    } finally {
      setLoading(false);
    }
  }, [page, search, branchFilter, statusFilter, scopeKey]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/employees', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          branch_id: Number(form.branch_id),
          department_id: Number(form.department_id),
          base_salary: Number(form.base_salary),
        }),
      });
      setShowAdd(false);
      showToast(`Karyawan "${form.full_name}" berhasil ditambahkan.`, 'success');
      setForm((f) => ({ ...f, employee_number: '', full_name: '', email: '' }));
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah karyawan.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Direktori Karyawan"
        subtitle="Daftar karyawan tersaring otomatis oleh RBAC Data Scope backend (cabang/departemen/tenant)."
        actions={
          hasPermission('hr.employee.create') && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold hover:bg-light-primary-container"
            >
              + Tambah Karyawan
            </button>
          )
        }
      />

      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <KpiCard label="Total Karyawan Visible" value={totalEmployees} hint="Sesuai scope akses Anda" />
        <KpiCard label="Halaman Aktif" value={`${page} / ${Math.max(1, Math.ceil(totalEmployees / 20))}`} tone="cyan" hint={`Menampilkan ${employees.length} baris`} />
        <KpiCard label="Pola Kerja Shift (Halaman)" value={employees.filter((e) => e.work_pattern === 'shift').length} tone="success" />
      </div>

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant flex flex-wrap gap-3 items-center justify-between">
          <input
            id="emp-search"
            name="search"
            type="text"
            placeholder="Cari nama, NIP, atau email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="px-3 py-1.5 rounded border border-light-outline-variant text-sm w-full sm:w-64"
          />
          <div className="flex flex-wrap gap-2">
            <select
              id="emp-branch-filter"
              name="branch_id"
              value={branchFilter}
              onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }}
              className="px-3 py-1.5 rounded border border-light-outline-variant text-sm"
            >
              <option value="">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              id="emp-status-filter"
              name="status"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="px-3 py-1.5 rounded border border-light-outline-variant text-sm"
            >
              <option value="">Semua Status</option>
              <option value="active">active</option>
              <option value="probation">probation</option>
              <option value="resigned">resigned</option>
              <option value="terminated">terminated</option>
            </select>
          </div>
        </div>

        <LoadingOverlay active={loading && employees.length > 0} label="Memuat daftar karyawan...">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr>
                <th className="px-4 py-3">NIP</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Cabang & Dept</th>
                <th className="px-4 py-3">Pola Kerja</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-light-surface-container-low/50">
                  <td className="px-4 py-3 font-mono text-xs">{emp.employee_number}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{emp.full_name}</div>
                    <div className="text-xs text-light-on-surface-variant">{emp.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>{emp.branch?.name}</div>
                    <div className="text-light-on-surface-variant">{emp.department?.name}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{emp.work_pattern} ({emp.employment_type})</td>
                  <td className="px-4 py-3"><StatusBadge status={emp.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelected(emp)}
                      className="text-xs font-semibold text-light-secondary hover:underline"
                    >
                      Lihat Detail
                    </button>
                  </td>
                </tr>
              ))}
              {loading && employees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-light-on-surface-variant">
                    <div className="inline-flex items-center gap-2.5">
                      <LoadingSpinner size="sm" />
                      <span>Memuat direktori karyawan...</span>
                    </div>
                  </td>
                </tr>
              ) : employees.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-light-on-surface-variant">
                    Tidak ada karyawan dalam filter atau scope akses Anda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </LoadingOverlay>

        <div className="px-4 py-3 border-t border-light-outline-variant flex items-center justify-between text-xs text-light-on-surface-variant">
          <span>Menampilkan {employees.length} dari {totalEmployees} karyawan</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded border border-light-outline-variant disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page * 20 >= totalEmployees}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-light-outline-variant disabled:opacity-50"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      <SlideDrawer
        open={Boolean(selected)}
        title={selected?.full_name || ''}
        subtitle={selected?.employee_number}
        onClose={() => setSelected(null)}
        footer={
          <>
            <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Tutup
            </button>
            {selected && (
              <Link
                to={`/profil-karyawan?id=${selected.id}`}
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold"
              >
                Buka Profil Lengkap
              </Link>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <div><span className="text-light-on-surface-variant">Cabang:</span> <strong>{selected.branch?.name}</strong></div>
            <div><span className="text-light-on-surface-variant">Departemen:</span> <strong>{selected.department?.name}</strong></div>
            <div><span className="text-light-on-surface-variant">Jabatan:</span> <strong>{selected.position?.title || '-'}</strong></div>
            <div><span className="text-light-on-surface-variant">Bergabung:</span> <strong>{selected.joined_at}</strong></div>
            {selected.base_salary !== undefined && (
              <div><span className="text-light-on-surface-variant">Gaji Pokok:</span> <strong>{formatIdr(selected.base_salary)}</strong></div>
            )}
          </div>
        )}
      </SlideDrawer>

      <SlideDrawer
        open={showAdd}
        title="Tambah Karyawan Baru"
        subtitle="Validasi Scope & Tenant Backend"
        onClose={() => setShowAdd(false)}
        footer={
          <>
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Batal
            </button>
            <button type="submit" form="add-emp-form" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              Simpan Karyawan
            </button>
          </>
        }
      >
        <form id="add-emp-form" onSubmit={handleCreate} className="space-y-3">
          <div>
            <label htmlFor="new-nip" className="block text-xs font-semibold mb-1">NIP Karyawan</label>
            <input id="new-nip" required value={form.employee_number} onChange={(e) => setForm({ ...form, employee_number: e.target.value })} placeholder="EMP-2026-0901" className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" />
          </div>
          <div>
            <label htmlFor="new-name" className="block text-xs font-semibold mb-1">Nama Lengkap</label>
            <input id="new-name" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" />
          </div>
          <div>
            <label htmlFor="new-email" className="block text-xs font-semibold mb-1">Email</label>
            <input id="new-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" />
          </div>
          <div>
            <label htmlFor="new-branch" className="block text-xs font-semibold mb-1">Cabang</label>
            <select id="new-branch" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="new-dept" className="block text-xs font-semibold mb-1">Departemen</label>
            <select id="new-dept" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="new-salary" className="block text-xs font-semibold mb-1">Gaji Pokok (IDR)</label>
            <input id="new-salary" type="number" value={form.base_salary} onChange={(e) => setForm({ ...form, base_salary: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" />
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
}
