import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataLoadFrame, KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

type RbacTab = 'summary' | 'users' | 'roles' | 'matrix' | 'audit';

export function RbacAdminPage() {
  const { activeTenant, tenants, refreshMe, allTenantsMode, scopeKey } = useAuth();
  const effectiveAll = allTenantsMode && tenants.length > 1;
  const [tab, setTab] = useState<RbacTab>('summary');
  const [summary, setSummary] = useState<any | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // User filters & inspection
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [detailUser, setDetailUser] = useState<any | null>(null);

  // Role detail view
  const [detailRole, setDetailRole] = useState<any | null>(null);
  const [roleDetailTab, setRoleDetailTab] = useState<'ringkasan' | 'permission' | 'pengguna' | 'scope' | 'riwayat'>('ringkasan');

  // Permission Matrix
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [draftPermIds, setDraftPermIds] = useState<number[]>([]);
  const [permSearch, setPermSearch] = useState('');
  const [permModuleFilter, setPermModuleFilter] = useState('');
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [permReason, setPermReason] = useState('');

  // Edit User Access
  const [editUser, setEditUser] = useState<any | null>(null);
  const [editRoleId, setEditRoleId] = useState<string>('');
  const [editScopeType, setEditScopeType] = useState<string>('tenant');
  const [editScopeId, setEditScopeId] = useState<string>('');
  const [editReason, setEditReason] = useState('');

  // Create User
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: 'password123', role_id: '', scope_type: 'tenant', scope_id: '' });

  // Audit Log filter
  const [auditSearch, setAuditSearch] = useState('');

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setError(null);
    setLoading(true);
    const qs = effectiveAll ? '?all_tenants=1' : '';
    try {
      const [sumRes, usrRes, rolRes, prmRes, unitRes, logRes] = await Promise.all([
        apiRequest<any>(`/admin/summary${qs}`),
        apiRequest<any[]>(`/admin/users${qs}`),
        apiRequest<any[]>('/admin/roles'),
        apiRequest<any[]>('/admin/permissions'),
        apiRequest<{ branches: any[]; departments: any[] }>('/organization/units'),
        apiRequest<any[]>(`/admin/audit-logs${qs}`),
      ]);
      setSummary(sumRes.data);
      setUsers(usrRes.data);
      setRoles(rolRes.data);
      setPermissions(prmRes.data);
      setBranches(unitRes.data.branches);
      setDepartments(unitRes.data.departments);
      setAuditLogs(logRes.data);

      const defaultRole = rolRes.data.find((r) => r.name === 'hr') || rolRes.data[0];
      if (!selectedRoleId && defaultRole) {
        setSelectedRoleId(defaultRole.id);
        setDraftPermIds(defaultRole.permissions.map((p: any) => p.id));
      }
      if (!newUser.role_id && defaultRole) {
        setNewUser((u) => ({ ...u, role_id: String(defaultRole.id), scope_id: String(unitRes.data.branches[0]?.id || '') }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan akses.');
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId, effectiveAll]);

  useEffect(() => { loadAll(); }, [scopeKey, effectiveAll]);

  const handleSelectRole = (roleId: number) => {
    setSelectedRoleId(roleId);
    const r = roles.find((item) => item.id === roleId);
    setDraftPermIds(r ? r.permissions.map((p: any) => p.id) : []);
  };

  const resetDraftPerms = () => {
    const r = roles.find((item) => item.id === selectedRoleId);
    setDraftPermIds(r ? r.permissions.map((p: any) => p.id) : []);
    setMsg('Perubahan pada matriks permission dibatalkan.');
  };

  const togglePerm = (permId: number) => {
    setDraftPermIds((prev) => (prev.includes(permId) ? prev.filter((id) => id !== permId) : [...prev, permId]));
  };

  const saveRolePermissions = async () => {
    if (!selectedRoleId) return;
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/admin/roles/${selectedRoleId}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ permission_ids: draftPermIds, reason: permReason || 'Pembaruan matriks RBAC' }),
      });
      setConfirmSaveOpen(false);
      setPermReason('');
      setMsg('Matriks permission berhasil disimpan, cache diinvalidasi, dan dicatat di Audit Log.');
      await loadAll();
      await refreshMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan permission.');
    }
  };

  const openUserAccess = (u: any) => {
    setEditUser(u);
    setEditRoleId(String(u.role?.id || roles[0]?.id || ''));
    const firstScope = u.data_scopes?.[0];
    setEditScopeType(firstScope?.scope_type || 'tenant');
    setEditScopeId(String(firstScope?.scope_id || branches[0]?.id || departments[0]?.id || ''));
    setEditReason('');
  };

  const saveUserAccess = async (e: FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setError(null);
    setMsg(null);
    const needsId = editScopeType === 'branch' || editScopeType === 'department';
    try {
      await apiRequest(`/admin/users/${editUser.id}/access`, {
        method: 'PATCH',
        body: JSON.stringify({
          role_id: Number(editRoleId),
          scopes: [{ scope_type: editScopeType, scope_id: needsId ? Number(editScopeId) : null }],
          reason: editReason || 'Penyesuaian akses pengguna',
        }),
      });
      setEditUser(null);
      setMsg(`Hak akses ${editUser.name} berhasil diperbarui & dicatat ke Audit Log.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah akses pengguna.');
    }
  };

  const toggleUserActive = async (u: any) => {
    setError(null);
    setMsg(null);
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    try {
      await apiRequest(`/admin/users/${u.id}/access`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, reason: `Ubah status akun ke ${nextStatus}` }),
      });
      setMsg(`Akun ${u.email} diubah menjadi ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status.');
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const needsId = newUser.scope_type === 'branch' || newUser.scope_type === 'department';
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          ...newUser,
          role_id: Number(newUser.role_id),
          scope_id: needsId ? Number(newUser.scope_id) : null,
        }),
      });
      setShowCreateUser(false);
      setNewUser((u) => ({ ...u, name: '', email: '' }));
      setMsg('Pengguna baru berhasil ditambahkan dengan role dan data scope.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat pengguna.');
    }
  };

  const filteredUsers = users.filter((u) => {
    if (userSearch && !`${u.name} ${u.email}`.toLowerCase().includes(userSearch.toLowerCase())) return false;
    if (userRoleFilter && u.role?.name !== userRoleFilter) return false;
    if (userStatusFilter && u.status !== userStatusFilter) return false;
    return true;
  });

  const allModules = Array.from(new Set(permissions.map((p) => p.module)));
  const visibleModules = allModules.filter((m) => !permModuleFilter || m === permModuleFilter);

  const filteredLogs = auditLogs.filter((l) => {
    if (!auditSearch) return true;
    return `${l.action} ${l.actor?.email || ''} ${l.resource_type} ${l.reason || ''}`.toLowerCase().includes(auditSearch.toLowerCase());
  });

  const scopeSummaryLabel = (type: string, idStr: string) => {
    if (type === 'tenant') return 'Seluruh perusahaan (tenant)';
    if (type === 'assigned') return 'Hanya data milik pengguna sendiri';
    if (type === 'branch') return `Cabang: ${branches.find((b) => String(b.id) === idStr)?.name || idStr}`;
    if (type === 'department') return `Departemen: ${departments.find((d) => String(d.id) === idStr)?.name || idStr}`;
    return type;
  };

  return (
    <div>
      <PageHeader
        title="Pengaturan Akses & RBAC"
        subtitle={`Ringkasan akses, manajemen pengguna, role, matriks permission, data scope, dan audit log (${effectiveAll ? `Seluruh ${tenants.length} PT` : activeTenant?.name || 'Tenant Aktif'}).`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowCreateUser(true)} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              + Tambah Pengguna
            </button>
          </div>
        }
      />

      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm font-medium">{error}</div>}
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm font-medium">{msg}</div>}

      <div className="flex flex-wrap gap-2 mb-6">
        {(
          [
            ['summary', 'Ringkasan Akses'],
            ['users', 'Manajemen Pengguna'],
            ['roles', 'Manajemen Role'],
            ['matrix', 'Matriks Permission'],
            ['audit', 'Riwayat Perubahan Akses'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id); setDetailRole(null); }}
            className={`px-3.5 py-2 rounded text-xs font-semibold ${
              tab === id ? 'bg-light-primary text-white' : 'bg-light-surface-container-lowest border border-light-outline-variant'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <DataLoadFrame
        loading={loading}
        hasData={Boolean(summary)}
        loadingLabel="Memuat pengaturan akses & RBAC..."
        refreshLabel={effectiveAll ? 'Memuat konsolidasi seluruh PT...' : 'Memperbarui data akses...'}
      >
      {tab === 'summary' && summary && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-4 gap-4">
            <KpiCard label="Pengguna Aktif" value={summary.active_users} tone="success" />
            <KpiCard label="Total Role" value={summary.roles_count} />
            <KpiCard label="Total Permission" value={summary.permissions_count} tone="cyan" />
            <KpiCard label="Tanpa Role" value={summary.users_without_role} tone={summary.users_without_role > 0 ? 'warning' : 'default'} />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-3">
              <h2 className="text-sm font-semibold">Peringatan Keamanan & Pintasan Pengelolaan</h2>
              <p className="text-xs text-light-on-surface-variant">
                Pastikan role <code>platform_superadmin</code> hanya diberikan untuk akun lintas tenant yang diaudit, serta pisahkan pembuat dan approver payroll.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={() => setTab('users')} className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold">Kelola Pengguna</button>
                <button type="button" onClick={() => setTab('roles')} className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold">Kelola Role</button>
                <button type="button" onClick={() => setTab('matrix')} className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold">Buka Matriks Permission</button>
              </div>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
              <h2 className="text-sm font-semibold mb-3">Perubahan Akses Terbaru</h2>
              <div className="space-y-2 text-xs">
                {summary.recent_logs.map((l: any) => (
                  <div key={l.id} className="py-1.5 border-b last:border-0 border-light-outline-variant flex justify-between">
                    <span><strong className="font-mono">{l.action}</strong> ({l.actor?.name || 'System'})</span>
                    <span className="text-light-on-surface-variant">{new Date(l.created_at).toLocaleString('id-ID')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant flex flex-wrap gap-2.5 items-center justify-between">
            <input id="rbac-user-search" placeholder="Cari nama atau email..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm w-full sm:w-64" />
            <div className="flex flex-wrap gap-2">
              <select id="rbac-user-role-filter" value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm">
                <option value="">Semua Role</option>
                {roles.map((r) => <option key={r.id} value={r.name}>{r.display_name}</option>)}
              </select>
              <select id="rbac-user-status-filter" value={userStatusFilter} onChange={(e) => setUserStatusFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm">
                <option value="">Semua Status</option>
                <option value="active">active</option>
                <option value="inactive">inactive</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Pengguna</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Data Scope</th><th className="px-4 py-3">Terakhir Login</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{u.name}</div>
                      <div className="text-xs text-light-on-surface-variant">{u.email}</div>
                      {u.tenant_codes?.length > 0 && <div className="text-[10px] font-mono text-light-cyan mt-0.5">PT: {u.tenant_codes.join(', ')}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{u.role?.display_name || '-'}</td>
                    <td className="px-4 py-3 text-xs font-mono">{u.data_scopes?.map((s: any) => `${s.scope_type}${s.scope_id ? `#${s.scope_id}` : ''}`).join(', ') || '-'}</td>
                    <td className="px-4 py-3 text-xs">{u.last_login_at ? new Date(u.last_login_at).toLocaleString('id-ID') : 'Belum pernah'}</td>
                    <td className="px-4 py-3"><StatusBadge status={u.status} /></td>
                    <td className="px-4 py-3 text-right space-x-2.5">
                      <button type="button" onClick={() => setDetailUser(u)} className="text-xs font-semibold text-light-on-surface hover:underline">Detail</button>
                      <button type="button" onClick={() => openUserAccess(u)} className="text-xs font-semibold text-light-secondary hover:underline">Atur Scope</button>
                      <button type="button" onClick={() => toggleUserActive(u)} className="text-xs font-semibold text-light-on-surface-variant hover:underline">{u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'roles' && !detailRole && (
        <div className="grid md:grid-cols-2 gap-4">
          {roles.map((r) => (
            <div key={r.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold">{r.display_name}</h3>
                  <StatusBadge status={r.is_system ? 'Sistem' : 'Kustom'} />
                </div>
                <div className="text-xs font-mono text-light-on-surface-variant mt-0.5">{r.name}</div>
                <p className="text-xs text-light-on-surface-variant mt-2">{r.description}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
                <div className="text-xs"><strong>{r.users_count}</strong> pengguna · <strong>{r.permissions.length}</strong> permission</div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setDetailRole(r); setRoleDetailTab('ringkasan'); }} className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold">Lihat Detail</button>
                  <button type="button" onClick={() => { handleSelectRole(r.id); setTab('matrix'); }} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">Atur Permission</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'roles' && detailRole && (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Detail Role: {detailRole.display_name}</h2>
              <p className="text-xs text-light-on-surface-variant">{detailRole.description}</p>
            </div>
            <button type="button" onClick={() => setDetailRole(null)} className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold">Kembali ke Daftar Role</button>
          </div>
          <div className="flex flex-wrap gap-2 border-b border-light-outline-variant pb-3">
            {(['ringkasan', 'permission', 'pengguna', 'scope', 'riwayat'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setRoleDetailTab(t)} className={`px-3 py-1.5 rounded text-xs font-semibold capitalize ${roleDetailTab === t ? 'bg-light-primary text-white' : 'bg-light-surface-container-low'}`}>
                {t}
              </button>
            ))}
          </div>
          {roleDetailTab === 'ringkasan' && <div className="text-sm">Kode: <code className="font-mono">{detailRole.name}</code> · Pengguna: <strong>{detailRole.users_count}</strong> · Permission aktif: <strong>{detailRole.permissions.length}</strong></div>}
          {roleDetailTab === 'permission' && <div className="flex flex-wrap gap-1.5">{detailRole.permissions.map((p: any) => <span key={p.id} className="px-2 py-1 rounded bg-light-surface-container-low font-mono text-xs">{p.name}</span>)}</div>}
          {roleDetailTab === 'pengguna' && <div className="space-y-1 text-xs">{users.filter((u) => u.role?.id === detailRole.id).map((u) => <div key={u.id}>{u.name} ({u.email})</div>)}</div>}
          {roleDetailTab === 'scope' && <div className="text-xs text-light-on-surface-variant">Data scope diatur per pengguna pada tab Manajemen Pengguna (tenant / branch / department / assigned).</div>}
          {roleDetailTab === 'riwayat' && <div className="space-y-1 text-xs">{auditLogs.filter((l) => l.resource_type === 'role' && String(l.resource_id) === String(detailRole.id)).map((l) => <div key={l.id}>{new Date(l.created_at).toLocaleString('id-ID')} — {l.action}: {l.reason}</div>)}</div>}
        </div>
      )}

      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select id="rbac-role-select" value={selectedRoleId || ''} onChange={(e) => handleSelectRole(Number(e.target.value))} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm">
                {roles.map((r) => <option key={r.id} value={r.id}>{r.display_name} ({r.name})</option>)}
              </select>
              <input id="rbac-perm-search" placeholder="Cari permission..." value={permSearch} onChange={(e) => setPermSearch(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm w-48" />
              <select id="rbac-perm-module" value={permModuleFilter} onChange={(e) => setPermModuleFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm">
                <option value="">Semua Modul</option>
                {allModules.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={resetDraftPerms} className="px-3 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batalkan Perubahan</button>
              <button type="button" onClick={() => setConfirmSaveOpen(true)} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Simpan Matriks ({draftPermIds.length})</button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {visibleModules.map((mod) => {
              const modPerms = permissions.filter((p) => p.module === mod && (!permSearch || p.name.includes(permSearch.toLowerCase()) || p.description.toLowerCase().includes(permSearch.toLowerCase())));
              if (modPerms.length === 0) return null;
              const isCollapsed = collapsedModules[mod];
              return (
                <div key={mod} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
                  <button type="button" onClick={() => setCollapsedModules((c) => ({ ...c, [mod]: !c[mod] }))} className="w-full flex justify-between items-center text-xs font-bold uppercase tracking-wider text-light-secondary mb-2">
                    <span>Modul: {mod} ({modPerms.length})</span>
                    <span>{isCollapsed ? '+ Buka' : '− Ciutkan'}</span>
                  </button>
                  {!isCollapsed && (
                    <div className="space-y-2 mt-2">
                      {modPerms.map((p) => (
                        <label key={p.id} className="flex items-start gap-2.5 text-xs cursor-pointer">
                          <input type="checkbox" checked={draftPermIds.includes(p.id)} onChange={() => togglePerm(p.id)} className="mt-0.5" />
                          <span><span className="font-mono font-semibold">{p.name}</span><span className="block text-light-on-surface-variant">{p.description}</span></span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant flex flex-wrap justify-between gap-2">
            <input id="rbac-audit-search" placeholder="Filter aksi, pelaku, atau alasan..." value={auditSearch} onChange={(e) => setAuditSearch(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm w-full sm:w-72" />
            <span className="text-xs text-light-on-surface-variant self-center">Log bersifat append-only (read-only)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-light-surface-container-low uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Waktu</th><th className="px-4 py-3">Pelaku</th><th className="px-4 py-3">Aksi & Target</th><th className="px-4 py-3">Nilai Sebelum</th><th className="px-4 py-3">Nilai Sesudah</th><th className="px-4 py-3">Alasan</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 whitespace-nowrap">{new Date(log.created_at).toLocaleString('id-ID')}</td>
                    <td className="px-4 py-3">{log.actor?.email || 'System'}</td>
                    <td className="px-4 py-3 font-mono font-semibold">{log.action}<div className="font-normal text-light-on-surface-variant">{log.tenant_code ? `[${log.tenant_code}] ` : ''}{log.resource_type}#{log.resource_id || '-'}</div></td>
                    <td className="px-4 py-3 max-w-xs truncate font-mono">{log.before_data ? JSON.stringify(log.before_data) : '-'}</td>
                    <td className="px-4 py-3 max-w-xs truncate font-mono">{log.after_data ? JSON.stringify(log.after_data) : '-'}</td>
                    <td className="px-4 py-3">{log.reason || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </DataLoadFrame>

      <SlideDrawer open={confirmSaveOpen} title="Konfirmasi Perubahan Permission" subtitle="Aksi Sensitif RBAC" onClose={() => setConfirmSaveOpen(false)} footer={
        <>
          <button type="button" onClick={() => setConfirmSaveOpen(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
          <button type="button" onClick={saveRolePermissions} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Konfirmasi & Simpan</button>
        </>
      }>
        <p className="text-sm">Anda akan memperbarui matriks permission ({draftPermIds.length} izin) untuk role terpilih. Cache otorisasi akan langsung diinvalidasi.</p>
        <div>
          <label htmlFor="confirm-perm-reason" className="block text-xs font-semibold mb-1">Alasan Perubahan (Audit Log)</label>
          <input id="confirm-perm-reason" value={permReason} onChange={(e) => setPermReason(e.target.value)} placeholder="Contoh: Penyesuaian kewenangan HR" className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" />
        </div>
      </SlideDrawer>

      <SlideDrawer open={Boolean(detailUser)} title={`Detail Akses: ${detailUser?.name || ''}`} onClose={() => setDetailUser(null)} footer={
        <button type="button" onClick={() => setDetailUser(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Tutup</button>
      }>
        {detailUser && (
          <div className="space-y-3 text-sm">
            <div><strong>Email:</strong> {detailUser.email}</div>
            <div><strong>Role:</strong> {detailUser.role?.display_name || '-'}</div>
            <div><strong>Status:</strong> <StatusBadge status={detailUser.status} /></div>
            <div><strong>Data Scope:</strong> {detailUser.data_scopes?.map((s: any) => `${s.scope_type}${s.scope_id ? `#${s.scope_id}` : ''}`).join(', ') || '-'}</div>
            <div><strong>Login Terakhir:</strong> {detailUser.last_login_at ? new Date(detailUser.last_login_at).toLocaleString('id-ID') : 'Belum pernah'}</div>
          </div>
        )}
      </SlideDrawer>

      <SlideDrawer open={Boolean(editUser)} title={`Atur Role & Scope: ${editUser?.name || ''}`} onClose={() => setEditUser(null)} footer={
        <>
          <button type="button" onClick={() => setEditUser(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
          <button type="submit" form="edit-access-form" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Simpan Akses</button>
        </>
      }>
        <form id="edit-access-form" onSubmit={saveUserAccess} className="space-y-3">
          <div>
            <label htmlFor="edit-role" className="block text-xs font-semibold mb-1">Role</label>
            <select id="edit-role" value={editRoleId} onChange={(e) => setEditRoleId(e.target.value)} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">
              {roles.map((r) => <option key={r.id} value={r.id}>{r.display_name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="edit-scope-type" className="block text-xs font-semibold mb-1">Tipe Data Scope</label>
            <select id="edit-scope-type" value={editScopeType} onChange={(e) => { setEditScopeType(e.target.value); if (e.target.value === 'department' && departments[0]) setEditScopeId(String(departments[0].id)); if (e.target.value === 'branch' && branches[0]) setEditScopeId(String(branches[0].id)); }} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">
              <option value="tenant">Seluruh Perusahaan (tenant)</option>
              <option value="branch">Cabang Tertentu (branch)</option>
              <option value="department">Departemen Tertentu (department)</option>
              <option value="assigned">Hanya Data Sendiri (assigned)</option>
            </select>
          </div>
          {editScopeType === 'branch' && (
            <div><label htmlFor="edit-branch" className="block text-xs font-semibold mb-1">Pilih Cabang</label><select id="edit-branch" value={editScopeId} onChange={(e) => setEditScopeId(e.target.value)} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          )}
          {editScopeType === 'department' && (
            <div><label htmlFor="edit-dept" className="block text-xs font-semibold mb-1">Pilih Departemen</label><select id="edit-dept" value={editScopeId} onChange={(e) => setEditScopeId(e.target.value)} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          )}
          <div className="p-3 rounded bg-light-surface-container-low text-xs">
            <strong>Ringkasan Cakupan:</strong> {scopeSummaryLabel(editScopeType, editScopeId)}
          </div>
          <div><label htmlFor="edit-reason" className="block text-xs font-semibold mb-1">Alasan Perubahan</label><input id="edit-reason" value={editReason} onChange={(e) => setEditReason(e.target.value)} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
        </form>
      </SlideDrawer>

      <SlideDrawer open={showCreateUser} title="Tambah Pengguna Baru" onClose={() => setShowCreateUser(false)} footer={
        <>
          <button type="button" onClick={() => setShowCreateUser(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
          <button type="submit" form="create-user-form" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Buat Akun</button>
        </>
      }>
        <form id="create-user-form" onSubmit={handleCreateUser} className="space-y-3">
          <div><label htmlFor="nu-name" className="block text-xs font-semibold mb-1">Nama</label><input id="nu-name" required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="nu-email" className="block text-xs font-semibold mb-1">Email</label><input id="nu-email" type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="nu-pw" className="block text-xs font-semibold mb-1">Password Awal</label><input id="nu-pw" type="password" required minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="nu-role" className="block text-xs font-semibold mb-1">Role</label><select id="nu-role" value={newUser.role_id} onChange={(e) => setNewUser({ ...newUser, role_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{roles.map((r) => <option key={r.id} value={r.id}>{r.display_name}</option>)}</select></div>
          <div><label htmlFor="nu-scope" className="block text-xs font-semibold mb-1">Data Scope</label><select id="nu-scope" value={newUser.scope_type} onChange={(e) => setNewUser({ ...newUser, scope_type: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"><option value="tenant">Seluruh Perusahaan</option><option value="branch">Cabang Tertentu</option><option value="department">Departemen Tertentu</option></select></div>
          {newUser.scope_type === 'branch' && (
            <div><label htmlFor="nu-branch" className="block text-xs font-semibold mb-1">Cabang</label><select id="nu-branch" value={newUser.scope_id} onChange={(e) => setNewUser({ ...newUser, scope_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          )}
          {newUser.scope_type === 'department' && (
            <div><label htmlFor="nu-dept" className="block text-xs font-semibold mb-1">Departemen</label><select id="nu-dept" value={newUser.scope_id} onChange={(e) => setNewUser({ ...newUser, scope_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          )}
        </form>
      </SlideDrawer>
    </div>
  );
}
