import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { KpiCard, LoadingOverlay, LoadingPanel, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr } from '../lib/api';

export type MasterTabKey =
  | 'menus'
  | 'employees'
  | 'org'
  | 'positions'
  | 'shifts'
  | 'leave_types'
  | 'retail';

type EntityFormKey =
  | 'menus'
  | 'employees'
  | 'branches'
  | 'departments'
  | 'positions'
  | 'shifts'
  | 'leave_types'
  | 'products'
  | 'suppliers';

interface MasterOverviewData {
  menus: any[];
  employees_count: number;
  active_employees_count: number;
  branches: any[];
  departments: any[];
  positions: any[];
  shifts: any[];
  leave_types: any[];
  products: any[];
  suppliers: any[];
}

const HOURS_ONLY = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

const TABS: { key: MasterTabKey; label: string; permission: string }[] = [
  { key: 'menus', label: 'Master Menu', permission: 'admin.role.view' },
  { key: 'employees', label: 'Master Karyawan', permission: 'hr.employee.view' },
  { key: 'org', label: 'Cabang & Departemen', permission: 'hr.organization.view' },
  { key: 'positions', label: 'Jabatan', permission: 'hr.organization.view' },
  { key: 'shifts', label: 'Master Shift', permission: 'hr.schedule.view' },
  { key: 'leave_types', label: 'Jenis Cuti', permission: 'hr.leave.view' },
  { key: 'retail', label: 'Produk & Supplier', permission: 'finance.budget.view' },
];

export function MasterDataPage({ defaultTab = 'menus' }: { defaultTab?: MasterTabKey }) {
  const { activeTenant, hasPermission, refreshMenus } = useAuth();
  const canManageOrg = hasPermission('hr.organization.manage');
  const canManageMenu = hasPermission('admin.role.manage');
  const canManageRetail = hasPermission('finance.budget.manage') || hasPermission('admin.system.manage');
  const canCreateEmp = hasPermission('hr.employee.create');
  const canUpdateEmp = hasPermission('hr.employee.update');
  const canDeleteEmp = hasPermission('hr.employee.delete');
  const canViewComp = hasPermission('hr.compensation.view');
  const canViewMenu = hasPermission('admin.role.view');
  const canViewShifts = hasPermission('hr.schedule.view');
  const canViewLeaveTypes = hasPermission('hr.leave.view');
  const canViewRetail = hasPermission('finance.budget.view') || hasPermission('admin.system.manage');

  const visibleTabs = useMemo(
    () => TABS.filter((t) => hasPermission(t.permission) || (t.key === 'retail' && hasPermission('admin.system.manage'))),
    [hasPermission]
  );

  const resolvedDefault = useMemo<MasterTabKey>(() => {
    if (visibleTabs.some((t) => t.key === defaultTab)) return defaultTab;
    return visibleTabs[0]?.key ?? 'employees';
  }, [defaultTab, visibleTabs]);

  const [activeTab, setActiveTab] = useState<MasterTabKey>(resolvedDefault);
  const [search, setSearch] = useState('');
  const [empPage, setEmpPage] = useState(1);
  const [empBranchFilter, setEmpBranchFilter] = useState('');
  const [empStatusFilter, setEmpStatusFilter] = useState('');
  const [employees, setEmployees] = useState<any[]>([]);
  const [empTotal, setEmpTotal] = useState(0);
  const [data, setData] = useState<MasterOverviewData>({
    menus: [],
    employees_count: 0,
    active_employees_count: 0,
    branches: [],
    departments: [],
    positions: [],
    shifts: [],
    leave_types: [],
    products: [],
    suppliers: [],
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [drawer, setDrawer] = useState<{
    open: boolean;
    entity: EntityFormKey;
    mode: 'create' | 'edit';
    id?: number;
    form: Record<string, any>;
  }>({
    open: false,
    entity: 'employees',
    mode: 'create',
    form: {},
  });

  useEffect(() => {
    setActiveTab(resolvedDefault);
  }, [resolvedDefault]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await apiRequest<MasterOverviewData>('/master-data/overview');
      setData(res.data);
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal memuat data master.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id]);

  const loadEmployees = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ page: String(empPage), per_page: '20' });
      if (search.trim()) qs.set('search', search.trim());
      if (empBranchFilter) qs.set('branch_id', empBranchFilter);
      if (empStatusFilter) qs.set('status', empStatusFilter);
      const res = await apiRequest<any[]>(`/employees?${qs.toString()}`);
      setEmployees(res.data);
      setEmpTotal(Number(res.meta?.total ?? res.data.length));
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal memuat data karyawan.');
    }
  }, [empPage, search, empBranchFilter, empStatusFilter, activeTenant?.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (activeTab === 'employees') {
      loadEmployees();
    }
  }, [activeTab, loadEmployees]);

  const openModal = (entity: EntityFormKey, mode: 'create' | 'edit', item?: any) => {
    const defaults: Record<EntityFormKey, Record<string, any>> = {
      menus: { path: '', label: '', group_name: 'Master Data', icon: 'dataset', permission: 'hr.organization.view', sort_order: 248, is_active: true },
      employees: {
        employee_number: '',
        full_name: '',
        email: '',
        phone: '',
        branch_id: String(data.branches[0]?.id ?? ''),
        department_id: String(data.departments[0]?.id ?? ''),
        position_id: String(data.positions[0]?.id ?? ''),
        employment_type: 'permanent',
        work_pattern: 'fixed',
        status: 'active',
        joined_at: '2026-12-16',
        base_salary: 8500000,
        reason: '',
      },
      branches: { code: '', name: '', city: '', region: '', kpi_score: 85, status: 'active' },
      departments: { branch_id: String(data.branches[0]?.id ?? ''), code: '', name: '', status: 'active' },
      positions: {
        code: '',
        title: '',
        job_family: 'Operasional',
        job_level: 'L2',
        department_id: String(data.departments[0]?.id ?? ''),
        headcount_target: 5,
        base_salary_min: 5000000,
        base_salary_max: 9000000,
        status: 'active',
      },
      shifts: { code: '', name: '', start_time: '08:00', end_time: '17:00', is_active: true },
      leave_types: { code: '', name: '', annual_quota: 12, allow_negative: false },
      products: { code: '', category_code: 'CAT-01', name: '', unit_price: 50000, unit_cost: 35000, supplier_code: String(data.suppliers[0]?.code ?? '') },
      suppliers: { code: '', name: '', city: 'Jakarta', status: 'active' },
    };

    const form = mode === 'edit' && item
      ? {
          ...defaults[entity],
          ...item,
          branch_id: item.branch_id ? String(item.branch_id) : item.branch?.id ? String(item.branch.id) : '',
          department_id: item.department_id ? String(item.department_id) : item.department?.id ? String(item.department.id) : '',
          position_id: item.position_id ? String(item.position_id) : item.position?.id ? String(item.position.id) : '',
          joined_at: item.joined_at ? String(item.joined_at).slice(0, 10) : '',
        }
      : defaults[entity];

    setDrawer({ open: true, entity, mode, id: item?.id, form });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);

    const { entity, mode, id, form } = drawer;
    const pathMap: Record<EntityFormKey, { create: string; update: (rid: number) => string }> = {
      menus: { create: '/master-data/menus', update: (rid) => `/master-data/menus/${rid}` },
      employees: { create: '/employees', update: (rid) => `/employees/${rid}` },
      branches: { create: '/master-data/branches', update: (rid) => `/master-data/branches/${rid}` },
      departments: { create: '/master-data/departments', update: (rid) => `/master-data/departments/${rid}` },
      positions: { create: '/positions', update: (rid) => `/master-data/positions/${rid}` },
      shifts: { create: '/master-data/shifts', update: (rid) => `/master-data/shifts/${rid}` },
      leave_types: { create: '/master-data/leave-types', update: (rid) => `/master-data/leave-types/${rid}` },
      products: { create: '/master-data/products', update: (rid) => `/master-data/products/${rid}` },
      suppliers: { create: '/master-data/suppliers', update: (rid) => `/master-data/suppliers/${rid}` },
    };

    const payload: Record<string, any> = { ...form };
    if (payload.branch_id === '') payload.branch_id = null;
    else if (payload.branch_id !== undefined) payload.branch_id = Number(payload.branch_id);
    if (payload.department_id === '') payload.department_id = null;
    else if (payload.department_id !== undefined) payload.department_id = Number(payload.department_id);
    if (payload.position_id === '') payload.position_id = null;
    else if (payload.position_id !== undefined) payload.position_id = Number(payload.position_id);
    if (entity === 'employees' && mode === 'edit') {
      delete payload.employee_number;
      delete payload.email;
      delete payload.joined_at;
      delete payload.base_salary;
      delete payload.employment_type;
    }

    try {
      const targetUrl = mode === 'create' ? pathMap[entity].create : pathMap[entity].update(id!);
      await apiRequest(targetUrl, {
        method: mode === 'create' ? 'POST' : 'PATCH',
        body: JSON.stringify(payload),
      });
      setDrawer((d) => ({ ...d, open: false }));
      setMsg(`Data ${entity} berhasil ${mode === 'create' ? 'ditambahkan' : 'diperbarui'}.`);
      await load();
      if (entity === 'employees') await loadEmployees();
      if (entity === 'menus') await refreshMenus();
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal menyimpan data master.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entity: 'menus' | 'employees', id: number, label: string) => {
    setMsg(null);
    setErr(null);
    try {
      const targetUrl = entity === 'employees' ? `/employees/${id}` : `/master-data/menus/${id}`;
      await apiRequest(targetUrl, { method: 'DELETE' });
      setMsg(`${label} berhasil ${entity === 'employees' ? 'diarsipkan' : 'dihapus'}.`);
      await load();
      if (entity === 'employees') await loadEmployees();
      if (entity === 'menus') await refreshMenus();
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal memproses data.');
    }
  };

  const q = search.trim().toLowerCase();
  const match = useCallback(
    (fields: (string | number | null | undefined)[]) =>
      !q || fields.some((f) => String(f ?? '').toLowerCase().includes(q)),
    [q]
  );

  const filtered = useMemo(() => ({
    menus: data.menus.filter((m) => match([m.label, m.path, m.group_name, m.permission])),
    branches: data.branches.filter((b) => match([b.code, b.name, b.city, b.region])),
    departments: data.departments.filter((d) => match([d.code, d.name, d.branch?.name])),
    positions: data.positions.filter((p) => match([p.code, p.title, p.job_family, p.job_level])),
    shifts: data.shifts.filter((s) => match([s.code, s.name, s.start_time, s.end_time])),
    leave_types: data.leave_types.filter((l) => match([l.code, l.name])),
    products: data.products.filter((p) => match([p.code, p.name, p.category_code, p.supplier_code])),
    suppliers: data.suppliers.filter((s) => match([s.code, s.name, s.city])),
  }), [data, match]);

  const setField = (key: string, val: any) =>
    setDrawer((d) => ({ ...d, form: { ...d.form, [key]: val } }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Modul Master Data"
        subtitle="Pusat pengelolaan Master Data Menu (sinkron ke sidebar), Karyawan, Struktur Organisasi, Shift, Cuti, dan Retail."
        actions={
          <div className="flex flex-wrap gap-2">
            {activeTab === 'menus' && canManageMenu && (
              <button type="button" onClick={() => openModal('menus', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                + Tambah Menu
              </button>
            )}
            {activeTab === 'employees' && canCreateEmp && (
              <button type="button" onClick={() => openModal('employees', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                + Tambah Karyawan
              </button>
            )}
            {activeTab === 'org' && canManageOrg && (
              <>
                <button type="button" onClick={() => openModal('branches', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                  + Tambah Cabang
                </button>
                <button type="button" onClick={() => openModal('departments', 'create')} className="px-3 py-1.5 rounded bg-light-secondary text-white text-xs font-semibold">
                  + Tambah Departemen
                </button>
              </>
            )}
            {activeTab === 'positions' && canManageOrg && (
              <button type="button" onClick={() => openModal('positions', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                + Tambah Jabatan
              </button>
            )}
            {activeTab === 'shifts' && canManageOrg && (
              <button type="button" onClick={() => openModal('shifts', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                + Tambah Shift
              </button>
            )}
            {activeTab === 'leave_types' && canManageOrg && (
              <button type="button" onClick={() => openModal('leave_types', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                + Tambah Jenis Cuti
              </button>
            )}
            {activeTab === 'retail' && canManageRetail && (
              <>
                <button type="button" onClick={() => openModal('products', 'create')} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                  + Tambah Produk
                </button>
                <button type="button" onClick={() => openModal('suppliers', 'create')} className="px-3 py-1.5 rounded bg-light-secondary text-white text-xs font-semibold">
                  + Tambah Supplier
                </button>
              </>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {canViewMenu && <KpiCard label="Master Menu" value={data.menus.length} hint={`${data.menus.filter((m) => m.is_active).length} aktif`} />}
        <KpiCard label="Master Karyawan" value={data.employees_count} tone="cyan" hint={`${data.active_employees_count} aktif`} />
        <KpiCard label="Cabang & Dept" value={`${data.branches.length} / ${data.departments.length}`} tone="success" hint={`${data.positions.length} jabatan`} />
        {(canViewShifts || canViewLeaveTypes) && (
          <KpiCard label="Shift & Jenis Cuti" value={`${data.shifts.length} / ${data.leave_types.length}`} hint="Aturan operasional HR" />
        )}
        {canViewRetail && (
          <KpiCard label="Produk & Supplier" value={`${data.products.length} / ${data.suppliers.length}`} hint="Master Retail & Keuangan" />
        )}
      </div>

      {msg && <div className="p-3 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
      {err && <div className="p-3 rounded bg-rose-100 text-rose-800 text-sm">{err}</div>}

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {visibleTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                activeTab === t.key
                  ? 'bg-light-primary text-white'
                  : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari di tab aktif..."
          className="px-3 py-1.5 border border-light-outline-variant rounded text-xs w-60 bg-white"
        />
      </div>

      {loading && data.menus.length === 0 ? (
        <LoadingPanel label="Memuat master data..." />
      ) : (
        <LoadingOverlay active={loading} label="Memperbarui master data...">
      {activeTab === 'menus' ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr><th className="px-4 py-3">Urut</th><th className="px-4 py-3">Grup</th><th className="px-4 py-3">Label Menu</th><th className="px-4 py-3">Path</th><th className="px-4 py-3">Permission</th><th className="px-4 py-3">Status</th>{canManageMenu && <th className="px-4 py-3">Aksi</th>}</tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.menus.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{m.sort_order}</td>
                  <td className="px-4 py-2.5 text-xs">{m.group_name}</td>
                  <td className="px-4 py-2.5 font-medium flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-light-primary">{m.icon}</span>
                    {m.label}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">{m.path}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{m.permission || '-'}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={m.is_active ? 'active' : 'inactive'} /></td>
                  {canManageMenu && (
                    <td className="px-4 py-2.5 flex gap-2">
                      <button type="button" onClick={() => openModal('menus', 'edit', m)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button>
                      <button type="button" onClick={() => handleDelete('menus', m.id, m.label)} className="px-2 py-1 rounded border border-rose-200 text-rose-700 text-xs font-semibold">Hapus</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'employees' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={empBranchFilter}
              onChange={(e) => { setEmpBranchFilter(e.target.value); setEmpPage(1); }}
              className="px-2.5 py-1.5 border border-light-outline-variant rounded text-xs bg-white"
            >
              <option value="">Semua Cabang</option>
              {data.branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
            </select>
            <select
              value={empStatusFilter}
              onChange={(e) => { setEmpStatusFilter(e.target.value); setEmpPage(1); }}
              className="px-2.5 py-1.5 border border-light-outline-variant rounded text-xs bg-white"
            >
              <option value="">Semua Status</option>
              <option value="active">active</option>
              <option value="probation">probation</option>
              <option value="resigned">resigned</option>
              <option value="terminated">terminated</option>
              <option value="archived">archived</option>
            </select>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">NIK</th><th className="px-4 py-3">Nama Karyawan</th><th className="px-4 py-3">Cabang / Dept</th><th className="px-4 py-3">Jabatan</th><th className="px-4 py-3">Pola Kerja</th><th className="px-4 py-3">Status</th>{(canUpdateEmp || canDeleteEmp) && <th className="px-4 py-3">Aksi</th>}</tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {employees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{emp.employee_number}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{emp.full_name}</div>
                      <div className="text-[11px] text-light-on-surface-variant">{emp.email}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs">{emp.branch?.name || '-'} · {emp.department?.name || '-'}</td>
                    <td className="px-4 py-2.5 text-xs">{emp.position?.title || '-'}</td>
                    <td className="px-4 py-2.5 text-xs">{emp.work_pattern === 'fixed' ? 'Office (Fixed)' : 'Non-Office (Shift)'}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={emp.status} /></td>
                    {(canUpdateEmp || canDeleteEmp) && (
                      <td className="px-4 py-2.5 flex gap-2">
                        {canUpdateEmp && <button type="button" onClick={() => openModal('employees', 'edit', emp)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button>}
                        {canDeleteEmp && <button type="button" onClick={() => handleDelete('employees', emp.id, emp.full_name)} className="px-2 py-1 rounded border border-rose-200 text-rose-700 text-xs font-semibold">Arsip</button>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
            <span>Halaman {empPage} dari {Math.max(1, Math.ceil(empTotal / 20))} • Total {empTotal} karyawan</span>
            <div className="flex gap-2">
              <button type="button" disabled={empPage <= 1} onClick={() => setEmpPage((p) => Math.max(1, p - 1))} className="px-3 py-1.5 rounded border border-light-outline-variant bg-white disabled:opacity-40">Sebelumnya</button>
              <button type="button" disabled={empPage >= Math.max(1, Math.ceil(empTotal / 20))} onClick={() => setEmpPage((p) => p + 1)} className="px-3 py-1.5 rounded border border-light-outline-variant bg-white disabled:opacity-40">Berikutnya</button>
            </div>
          </div>
        </div>
      ) : activeTab === 'org' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <div className="px-4 py-3 border-b border-light-outline-variant font-semibold text-xs uppercase text-light-on-surface-variant">Master Cabang ({filtered.branches.length})</div>
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-3 py-2.5">Kode</th><th className="px-3 py-2.5">Cabang</th><th className="px-3 py-2.5">Kota / Region</th><th className="px-3 py-2.5">Status</th>{canManageOrg && <th className="px-3 py-2.5">Aksi</th>}</tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.branches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-mono text-xs">{b.code}</td>
                    <td className="px-3 py-2 font-medium">{b.name}</td>
                    <td className="px-3 py-2 text-xs">{b.city} · {b.region}</td>
                    <td className="px-3 py-2"><StatusBadge status={b.status} /></td>
                    {canManageOrg && <td className="px-3 py-2"><button type="button" onClick={() => openModal('branches', 'edit', b)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <div className="px-4 py-3 border-b border-light-outline-variant font-semibold text-xs uppercase text-light-on-surface-variant">Master Departemen ({filtered.departments.length})</div>
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-3 py-2.5">Kode</th><th className="px-3 py-2.5">Departemen</th><th className="px-3 py-2.5">Cabang</th><th className="px-3 py-2.5">Status</th>{canManageOrg && <th className="px-3 py-2.5">Aksi</th>}</tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2 font-mono text-xs">{d.code}</td>
                    <td className="px-3 py-2 font-medium">{d.name}</td>
                    <td className="px-3 py-2 text-xs">{d.branch?.name || '-'}</td>
                    <td className="px-3 py-2"><StatusBadge status={d.status} /></td>
                    {canManageOrg && <td className="px-3 py-2"><button type="button" onClick={() => openModal('departments', 'edit', d)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'positions' ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Jabatan</th><th className="px-4 py-3">Family / Level</th><th className="px-4 py-3">Departemen</th><th className="px-4 py-3">Rentang Gaji</th><th className="px-4 py-3">Status</th>{canManageOrg && <th className="px-4 py-3">Aksi</th>}</tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.positions.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{p.code}</td>
                  <td className="px-4 py-2.5 font-medium">{p.title}</td>
                  <td className="px-4 py-2.5 text-xs">{p.job_family} ({p.job_level})</td>
                  <td className="px-4 py-2.5 text-xs">{p.department?.name || '-'}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{formatIdr(p.base_salary_min)} – {formatIdr(p.base_salary_max)}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={p.status} /></td>
                  {canManageOrg && <td className="px-4 py-2.5"><button type="button" onClick={() => openModal('positions', 'edit', p)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'shifts' ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr><th className="px-4 py-3">Kode Shift</th><th className="px-4 py-3">Nama Shift</th><th className="px-4 py-3">Jam Mulai</th><th className="px-4 py-3">Jam Selesai</th><th className="px-4 py-3">Status</th>{canManageOrg && <th className="px-4 py-3">Aksi</th>}</tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.shifts.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold">{s.code}</td>
                  <td className="px-4 py-2.5 font-medium">{s.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{s.start_time}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{s.end_time}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={s.is_active ? 'active' : 'inactive'} /></td>
                  {canManageOrg && <td className="px-4 py-2.5"><button type="button" onClick={() => openModal('shifts', 'edit', s)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'leave_types' ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Nama Jenis Cuti</th><th className="px-4 py-3">Kuota / Tahun</th><th className="px-4 py-3">Boleh Saldo Minus</th>{canManageOrg && <th className="px-4 py-3">Aksi</th>}</tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.leave_types.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{l.code}</td>
                  <td className="px-4 py-2.5 font-medium">{l.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{l.annual_quota} hari</td>
                  <td className="px-4 py-2.5 text-xs">{l.allow_negative ? 'Ya' : 'Tidak'}</td>
                  {canManageOrg && <td className="px-4 py-2.5"><button type="button" onClick={() => openModal('leave_types', 'edit', l)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <div className="px-4 py-3 border-b border-light-outline-variant font-semibold text-xs uppercase text-light-on-surface-variant">Master Produk ({filtered.products.length})</div>
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-3 py-2.5">Kode</th><th className="px-3 py-2.5">Produk</th><th className="px-3 py-2.5">Harga Jual</th><th className="px-3 py-2.5">Supplier</th>{canManageRetail && <th className="px-3 py-2.5">Aksi</th>}</tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono text-xs">{p.code}</td>
                    <td className="px-3 py-2 font-medium">{p.name}</td>
                    <td className="px-3 py-2 font-mono text-xs">{formatIdr(p.unit_price)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{p.supplier_code}</td>
                    {canManageRetail && <td className="px-3 py-2"><button type="button" onClick={() => openModal('products', 'edit', p)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <div className="px-4 py-3 border-b border-light-outline-variant font-semibold text-xs uppercase text-light-on-surface-variant">Master Supplier ({filtered.suppliers.length})</div>
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-3 py-2.5">Kode</th><th className="px-3 py-2.5">Nama Supplier</th><th className="px-3 py-2.5">Kota</th><th className="px-3 py-2.5">Status</th>{canManageRetail && <th className="px-3 py-2.5">Aksi</th>}</tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-mono text-xs">{s.code}</td>
                    <td className="px-3 py-2 font-medium">{s.name}</td>
                    <td className="px-3 py-2 text-xs">{s.city}</td>
                    <td className="px-3 py-2"><StatusBadge status={s.status} /></td>
                    {canManageRetail && <td className="px-3 py-2"><button type="button" onClick={() => openModal('suppliers', 'edit', s)} className="px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold">Edit</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </LoadingOverlay>
      )}

      <SlideDrawer
        open={drawer.open}
        title={`${drawer.mode === 'create' ? 'Tambah' : 'Edit'} ${drawer.entity.replace('_', ' ')}`}
        subtitle="Master Data CRUD"
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
      >
        <form onSubmit={handleSave} className="space-y-3 text-sm">
          {drawer.entity === 'menus' && (
            <>
              <div><label className="block text-xs font-semibold mb-1">Path Rute</label><input required value={drawer.form.path ?? ''} onChange={(e) => setField('path', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" placeholder="/contoh-menu" /></div>
              <div><label className="block text-xs font-semibold mb-1">Label Menu</label><input required value={drawer.form.label ?? ''} onChange={(e) => setField('label', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Grup Sidebar</label><input required value={drawer.form.group_name ?? ''} onChange={(e) => setField('group_name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                <div><label className="block text-xs font-semibold mb-1">Urutan</label><input type="number" required value={drawer.form.sort_order ?? 100} onChange={(e) => setField('sort_order', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Material Icon</label><input required value={drawer.form.icon ?? 'dataset'} onChange={(e) => setField('icon', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>
                <div><label className="block text-xs font-semibold mb-1">Permission RBAC</label><input value={drawer.form.permission ?? ''} onChange={(e) => setField('permission', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" placeholder="opsional" /></div>
              </div>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(drawer.form.is_active)} onChange={(e) => setField('is_active', e.target.checked)} /> Menu Aktif di Sidebar</label>
            </>
          )}

          {drawer.entity === 'employees' && (
            <>
              {drawer.mode === 'create' && (
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="block text-xs font-semibold mb-1">NIK / No. Karyawan</label><input required value={drawer.form.employee_number ?? ''} onChange={(e) => setField('employee_number', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" placeholder="EMP-1051" /></div>
                  <div><label className="block text-xs font-semibold mb-1">Email</label><input type="email" required value={drawer.form.email ?? ''} onChange={(e) => setField('email', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                </div>
              )}
              <div><label className="block text-xs font-semibold mb-1">Nama Lengkap</label><input required value={drawer.form.full_name ?? ''} onChange={(e) => setField('full_name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Telepon</label><input value={drawer.form.phone ?? ''} onChange={(e) => setField('phone', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Pola Kerja</label>
                  <select value={drawer.form.work_pattern ?? 'fixed'} onChange={(e) => setField('work_pattern', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs bg-white">
                    <option value="fixed">Office (fixed)</option>
                    <option value="shift">Non-Office (shift)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Cabang</label>
                  <select value={drawer.form.branch_id ?? ''} onChange={(e) => setField('branch_id', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs bg-white">
                    {data.branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Departemen</label>
                  <select value={drawer.form.department_id ?? ''} onChange={(e) => setField('department_id', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs bg-white">
                    {data.departments.map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Jabatan</label>
                  <select value={drawer.form.position_id ?? ''} onChange={(e) => setField('position_id', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs bg-white">
                    <option value="">-</option>
                    {data.positions.map((p) => <option key={p.id} value={String(p.id)}>{p.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Status</label>
                  <select value={drawer.form.status ?? 'active'} onChange={(e) => setField('status', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs bg-white">
                    <option value="active">active</option><option value="probation">probation</option><option value="leave">leave</option><option value="resigned">resigned</option><option value="terminated">terminated</option>
                  </select>
                </div>
              </div>
              {drawer.mode === 'create' ? (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Tipe Kontrak</label>
                    <select value={drawer.form.employment_type ?? 'permanent'} onChange={(e) => setField('employment_type', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs bg-white">
                      <option value="permanent">permanent</option><option value="contract">contract</option><option value="shift">shift</option>
                    </select>
                  </div>
                  <div><label className="block text-xs font-semibold mb-1">Tgl Masuk</label><input type="date" required value={drawer.form.joined_at ?? ''} onChange={(e) => setField('joined_at', e.target.value)} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs" /></div>
                  {canViewComp && <div><label className="block text-xs font-semibold mb-1">Gaji Pokok</label><input type="number" value={drawer.form.base_salary ?? 0} onChange={(e) => setField('base_salary', Number(e.target.value))} className="w-full px-2 py-2 border border-light-outline-variant rounded text-xs" /></div>}
                </div>
              ) : (
                <div><label className="block text-xs font-semibold mb-1">Alasan Perubahan / Mutasi</label><input value={drawer.form.reason ?? ''} onChange={(e) => setField('reason', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" placeholder="Opsional" /></div>
              )}
            </>
          )}

          {drawer.entity === 'branches' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Cabang</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Cabang</label><input required value={drawer.form.name ?? ''} onChange={(e) => setField('name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Kota</label><input required value={drawer.form.city ?? ''} onChange={(e) => setField('city', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                <div><label className="block text-xs font-semibold mb-1">Region</label><input required value={drawer.form.region ?? ''} onChange={(e) => setField('region', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              </div>
              <div><label className="block text-xs font-semibold mb-1">Status</label><select value={drawer.form.status ?? 'active'} onChange={(e) => setField('status', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs bg-white"><option value="active">active</option><option value="inactive">inactive</option></select></div>
            </>
          )}

          {drawer.entity === 'departments' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Departemen</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Departemen</label><input required value={drawer.form.name ?? ''} onChange={(e) => setField('name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div><label className="block text-xs font-semibold mb-1">Cabang</label><select value={drawer.form.branch_id ?? ''} onChange={(e) => setField('branch_id', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs bg-white"><option value="">Global</option>{data.branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}</select></div>
              <div><label className="block text-xs font-semibold mb-1">Status</label><select value={drawer.form.status ?? 'active'} onChange={(e) => setField('status', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs bg-white"><option value="active">active</option><option value="inactive">inactive</option></select></div>
            </>
          )}

          {drawer.entity === 'positions' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Jabatan</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Jabatan</label><input required value={drawer.form.title ?? ''} onChange={(e) => setField('title', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Job Family</label><input required value={drawer.form.job_family ?? ''} onChange={(e) => setField('job_family', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                <div><label className="block text-xs font-semibold mb-1">Level</label><input required value={drawer.form.job_level ?? ''} onChange={(e) => setField('job_level', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Gaji Min</label><input type="number" required value={drawer.form.base_salary_min ?? 0} onChange={(e) => setField('base_salary_min', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                <div><label className="block text-xs font-semibold mb-1">Gaji Max</label><input type="number" required value={drawer.form.base_salary_max ?? 0} onChange={(e) => setField('base_salary_max', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Departemen</label><select value={drawer.form.department_id ?? ''} onChange={(e) => setField('department_id', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs bg-white">{data.departments.map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}</select></div>
                <div><label className="block text-xs font-semibold mb-1">Target Headcount</label><input type="number" required value={drawer.form.headcount_target ?? 1} onChange={(e) => setField('headcount_target', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              </div>
            </>
          )}

          {drawer.entity === 'shifts' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Shift</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Shift</label><input required value={drawer.form.name ?? ''} onChange={(e) => setField('name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Jam Mulai (Jam Saja)</label>
                  <select value={drawer.form.start_time ?? '08:00'} onChange={(e) => setField('start_time', e.target.value)} className="w-full px-2.5 py-2 border border-light-outline-variant rounded text-xs font-mono bg-white">
                    {HOURS_ONLY.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Jam Selesai (Jam Saja)</label>
                  <select value={drawer.form.end_time ?? '17:00'} onChange={(e) => setField('end_time', e.target.value)} className="w-full px-2.5 py-2 border border-light-outline-variant rounded text-xs font-mono bg-white">
                    {HOURS_ONLY.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(drawer.form.is_active)} onChange={(e) => setField('is_active', e.target.checked)} /> Shift Aktif</label>
            </>
          )}

          {drawer.entity === 'leave_types' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Jenis Cuti</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Jenis Cuti</label><input required value={drawer.form.name ?? ''} onChange={(e) => setField('name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div><label className="block text-xs font-semibold mb-1">Kuota Tahunan (Hari)</label><input type="number" required value={drawer.form.annual_quota ?? 12} onChange={(e) => setField('annual_quota', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(drawer.form.allow_negative)} onChange={(e) => setField('allow_negative', e.target.checked)} /> Boleh Saldo Negatif</label>
            </>
          )}

          {drawer.entity === 'products' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Produk</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Produk</label><input required value={drawer.form.name ?? ''} onChange={(e) => setField('name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Kategori</label><input required value={drawer.form.category_code ?? ''} onChange={(e) => setField('category_code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>
                <div><label className="block text-xs font-semibold mb-1">Kode Supplier</label><input required value={drawer.form.supplier_code ?? ''} onChange={(e) => setField('supplier_code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs font-semibold mb-1">Harga Jual</label><input type="number" required value={drawer.form.unit_price ?? 0} onChange={(e) => setField('unit_price', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
                <div><label className="block text-xs font-semibold mb-1">Harga Pokok</label><input type="number" required value={drawer.form.unit_cost ?? 0} onChange={(e) => setField('unit_cost', Number(e.target.value))} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              </div>
            </>
          )}

          {drawer.entity === 'suppliers' && (
            <>
              {drawer.mode === 'create' && <div><label className="block text-xs font-semibold mb-1">Kode Supplier</label><input required value={drawer.form.code ?? ''} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs font-mono" /></div>}
              <div><label className="block text-xs font-semibold mb-1">Nama Supplier</label><input required value={drawer.form.name ?? ''} onChange={(e) => setField('name', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div><label className="block text-xs font-semibold mb-1">Kota</label><input required value={drawer.form.city ?? ''} onChange={(e) => setField('city', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs" /></div>
              <div><label className="block text-xs font-semibold mb-1">Status</label><select value={drawer.form.status ?? 'active'} onChange={(e) => setField('status', e.target.value)} className="w-full px-3 py-2 border border-light-outline-variant rounded text-xs bg-white"><option value="active">active</option><option value="inactive">inactive</option></select></div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDrawer((d) => ({ ...d, open: false }))} className="px-3 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
}
