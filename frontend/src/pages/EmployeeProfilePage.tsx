import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DataLoadFrame, KpiCard, PageHeader, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr } from '../lib/api';
import type { EmployeeItem } from './EmployeesDirectoryPage';

interface EmployeeDetail extends EmployeeItem {
  assignments?: { id: number; effective_date: string; reason: string; branch_id: number; department_id: number }[];
}

export function EmployeeProfilePage() {
  const [params] = useSearchParams();
  const { activeTenant, hasPermission } = useAuth();
  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [tab, setTab] = useState<'career' | 'attendance' | 'skills'>('career');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const idParam = params.get('id');
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        let targetId = idParam;
        if (!targetId) {
          const list = await apiRequest<EmployeeItem[]>('/employees');
          targetId = list.data[0]?.id ? String(list.data[0].id) : null;
        }
        if (!targetId) return;
        const res = await apiRequest<EmployeeDetail>(`/employees/${targetId}`);
        if (!cancelled) setEmployee(res.data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Gagal memuat profil karyawan.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [params, activeTenant?.id]);

  const handleStatusToggle = async () => {
    if (!employee) return;
    setError(null);
    setStatusMsg(null);
    const nextStatus = employee.status === 'active' ? 'leave' : 'active';
    try {
      const res = await apiRequest<EmployeeDetail>(`/employees/${employee.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, reason: 'Pembaruan status dari profil karyawan' }),
      });
      setEmployee((prev) => (prev ? { ...prev, status: res.data.status } : prev));
      setStatusMsg(`Status berhasil diperbarui menjadi ${res.data.status} (tercatat di Audit Log).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui data.');
    }
  };

  return (
    <div>
      <PageHeader
        title={employee ? employee.full_name : 'Profil Karyawan'}
        subtitle={employee ? `${employee.employee_number} · ${employee.branch?.name} · ${employee.department?.name}` : 'Memuat profil...'}
        actions={
          <>
            <Link to="/karyawan" className="px-3 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Kembali ke Direktori
            </Link>
            {employee && hasPermission('hr.employee.update') && (
              <button
                type="button"
                onClick={handleStatusToggle}
                className="px-3 py-2 rounded bg-light-primary text-white text-xs font-semibold"
              >
                Ubah Status ({employee.status === 'active' ? 'Set Cuti' : 'Set Aktif'})
              </button>
            )}
          </>
        }
      />

      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      {statusMsg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{statusMsg}</div>}

      <DataLoadFrame loading={loading} hasData={Boolean(employee)} loadingLabel="Memuat profil karyawan..." refreshLabel="Memperbarui profil karyawan...">
      {employee && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <KpiCard label="Posisi" value={employee.position?.title || 'Staff'} hint={`Level ${employee.position?.job_level || '-'}`} />
            <KpiCard label="Tanggal Bergabung" value={employee.joined_at} hint={employee.employment_type} />
            <KpiCard
              label="Kompensasi Dasar"
              value={employee.base_salary ? formatIdr(employee.base_salary) : 'Dibatasi RBAC'}
              tone="cyan"
            />
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
            <div className="flex gap-2 border-b border-light-outline-variant pb-3 mb-4">
              {(['career', 'attendance', 'skills'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 rounded text-xs font-semibold ${
                    tab === t ? 'bg-light-primary text-white' : 'bg-light-surface-container-low text-light-on-surface'
                  }`}
                >
                  {t === 'career' ? 'Ringkasan & Siklus Karir' : t === 'attendance' ? 'Jadwal & Kehadiran' : 'Kompetensi & Status'}
                </button>
              ))}
            </div>

            {tab === 'career' && (
              <div className="space-y-3">
                <div className="text-sm font-semibold">Riwayat Penempatan (Audit Trail)</div>
                {(employee.assignments || []).map((a) => (
                  <div key={a.id} className="p-3 rounded border border-light-outline-variant flex justify-between text-sm">
                    <span>{a.reason || 'Penempatan'}</span>
                    <span className="font-mono text-xs text-light-on-surface-variant">{a.effective_date}</span>
                  </div>
                ))}
              </div>
            )}
            {tab === 'attendance' && (
              <div className="text-sm text-light-on-surface-variant">
                Pola kerja: <strong>{employee.work_pattern}</strong> · Status saat ini: <StatusBadge status={employee.status} />
              </div>
            )}
            {tab === 'skills' && (
              <div className="text-sm text-light-on-surface-variant">
                Sertifikasi & pelatihan wajib diverifikasi melalui modul Pelatihan & Kompetensi.
              </div>
            )}
          </div>
        </>
      )}
      </DataLoadFrame>
    </div>
  );
}
