import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function AttendancePage() {
  const { hasPermission } = useAuth();
  const [events, setEvents] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [showCorrect, setShowCorrect] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [form, setForm] = useState({ employee_id: '', event_date: '2026-12-16', status: 'present', overtime_minutes: '0', notes: '' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const q = statusFilter ? `?status=${statusFilter}` : '';
    const [attRes, empRes] = await Promise.all([
      apiRequest<any[]>(`/attendance${q}`),
      apiRequest<any[]>('/employees'),
    ]);
    setEvents(attRes.data);
    setEmployees(empRes.data);
    if (!form.employee_id && empRes.data[0]) {
      setForm((f) => ({ ...f, employee_id: String(empRes.data[0].id) }));
    }
  }, [statusFilter]);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  const handleCorrect = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/attendance/corrections', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          employee_id: Number(form.employee_id),
          overtime_minutes: Number(form.overtime_minutes),
          idempotency_key: `CORR-${Date.now()}`,
        }),
      });
      setShowCorrect(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan koreksi.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Pemantauan Kehadiran & Lembur"
        subtitle="Log presensi idempoten dalam scope akses cabang Anda."
        actions={
          hasPermission('hr.attendance.correct') && (
            <button type="button" onClick={() => setShowCorrect(true)} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              + Catat Koreksi Absensi
            </button>
          )
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <div className="mb-4 flex justify-end">
        <select id="att-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
          <option value="">Semua Status</option>
          <option value="present">present</option>
          <option value="late">late</option>
          <option value="overtime">overtime</option>
        </select>
      </div>
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Karyawan</th><th className="px-4 py-3">Cabang</th><th className="px-4 py-3">Jam</th><th className="px-4 py-3">Lembur</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {events.map((ev) => (
              <tr key={ev.id}>
                <td className="px-4 py-3 font-mono text-xs">{ev.event_date?.slice(0, 10)}</td>
                <td className="px-4 py-3 font-medium">{ev.employee?.full_name}</td>
                <td className="px-4 py-3 text-xs">{ev.branch?.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{ev.check_in_time} – {ev.check_out_time}</td>
                <td className="px-4 py-3 tabular-nums">{ev.overtime_minutes} mnt</td>
                <td className="px-4 py-3"><StatusBadge status={ev.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SlideDrawer open={showCorrect} title="Koreksi Absensi" onClose={() => setShowCorrect(false)} footer={
        <>
          <button type="button" onClick={() => setShowCorrect(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
          <button type="submit" form="att-corr-form" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Simpan</button>
        </>
      }>
        <form id="att-corr-form" onSubmit={handleCorrect} className="space-y-3">
          <div>
            <label htmlFor="corr-emp" className="block text-xs font-semibold mb-1">Karyawan</label>
            <select id="corr-emp" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">
              {employees.map((em) => <option key={em.id} value={em.id}>{em.full_name}</option>)}
            </select>
          </div>
          <div><label htmlFor="corr-date" className="block text-xs font-semibold mb-1">Tanggal</label><input id="corr-date" type="date" required value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div>
            <label htmlFor="corr-status" className="block text-xs font-semibold mb-1">Status</label>
            <select id="corr-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">
              <option value="present">present</option><option value="late">late</option><option value="overtime">overtime</option>
            </select>
          </div>
          <div><label htmlFor="corr-notes" className="block text-xs font-semibold mb-1">Alasan Koreksi</label><input id="corr-notes" required value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
        </form>
      </SlideDrawer>
    </div>
  );
}

export function LeaveManagementPage() {
  const { hasPermission } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [reviewItem, setReviewItem] = useState<any | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ employee_id: '', leave_type_id: '', start_date: '2026-12-28', end_date: '2026-12-29', days_count: '2', reason: '' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [leaveRes, empRes] = await Promise.all([
      apiRequest<{ requests: any[]; leave_types: any[] }>('/leaves'),
      apiRequest<any[]>('/employees'),
    ]);
    setRequests(leaveRes.data.requests);
    setLeaveTypes(leaveRes.data.leave_types);
    setEmployees(empRes.data);
    setForm((f) => ({
      ...f,
      employee_id: f.employee_id || String(empRes.data[0]?.id || ''),
      leave_type_id: f.leave_type_id || String(leaveRes.data.leave_types[0]?.id || ''),
    }));
  }, []);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  const handleReview = async (decision: 'approved' | 'rejected') => {
    if (!reviewItem) return;
    setError(null);
    try {
      await apiRequest(`/leaves/${reviewItem.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: reviewNote }),
      });
      setReviewItem(null);
      setReviewNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses cuti.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/leaves', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          employee_id: Number(form.employee_id),
          leave_type_id: Number(form.leave_type_id),
          days_count: Number(form.days_count),
        }),
      });
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan cuti.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Cuti & Persetujuan"
        subtitle="Validasi saldo cuti otomatis dan drawer persetujuan yang selalu terlihat di viewport."
        actions={
          <button type="button" onClick={() => setShowAdd(true)} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
            + Ajukan Cuti / Izin
          </button>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <KpiCard label="Total Pengajuan" value={requests.length} />
        <KpiCard label="Menunggu Tinjauan" value={requests.filter((r) => r.status === 'submitted').length} tone="warning" />
        <KpiCard label="Disetujui" value={requests.filter((r) => r.status === 'approved').length} tone="success" />
      </div>

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">Karyawan</th><th className="px-4 py-3">Jenis & Periode</th><th className="px-4 py-3">Durasi</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {requests.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium">{r.employee?.full_name} <div className="text-xs text-light-on-surface-variant">{r.branch?.name}</div></td>
                <td className="px-4 py-3 text-xs">{r.leave_type?.name} · {r.start_date?.slice(0, 10)} s.d. {r.end_date?.slice(0, 10)}</td>
                <td className="px-4 py-3 tabular-nums">{r.days_count} hari</td>
                <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                <td className="px-4 py-3 text-right">
                  {r.status === 'submitted' && hasPermission('hr.leave.approve') && (
                    <button type="button" onClick={() => setReviewItem(r)} className="text-xs font-semibold text-light-secondary hover:underline">
                      Tinjau
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SlideDrawer
        open={Boolean(reviewItem)}
        title={reviewItem?.employee?.full_name || ''}
        subtitle="Alur Persetujuan Cuti"
        onClose={() => setReviewItem(null)}
        footer={
          <>
            <button type="button" onClick={() => handleReview('rejected')} className="px-4 py-2 rounded border border-light-error text-light-error text-xs font-semibold">
              Tolak
            </button>
            <button type="button" onClick={() => handleReview('approved')} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              Setujui Pengajuan
            </button>
          </>
        }
      >
        {reviewItem && (
          <div className="space-y-3 text-sm">
            <div><strong>Jenis:</strong> {reviewItem.leave_type?.name}</div>
            <div><strong>Tanggal:</strong> {reviewItem.start_date?.slice(0, 10)} – {reviewItem.end_date?.slice(0, 10)} ({reviewItem.days_count} hari)</div>
            <div><strong>Alasan:</strong> {reviewItem.reason}</div>
            <div>
              <label htmlFor="leave-review-note" className="block text-xs font-semibold mb-1">Catatan Reviewer</label>
              <textarea id="leave-review-note" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" rows={3} />
            </div>
          </div>
        )}
      </SlideDrawer>

      <SlideDrawer open={showAdd} title="Ajukan Cuti / Izin" onClose={() => setShowAdd(false)} footer={
        <>
          <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
          <button type="submit" form="leave-add-form" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Ajukan</button>
        </>
      }>
        <form id="leave-add-form" onSubmit={handleSubmit} className="space-y-3">
          <div><label htmlFor="lv-emp" className="block text-xs font-semibold mb-1">Karyawan</label><select id="lv-emp" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{employees.map((em) => <option key={em.id} value={em.id}>{em.full_name}</option>)}</select></div>
          <div><label htmlFor="lv-type" className="block text-xs font-semibold mb-1">Jenis Cuti</label><select id="lv-type" value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm">{leaveTypes.map((lt) => <option key={lt.id} value={lt.id}>{lt.name}</option>)}</select></div>
          <div><label htmlFor="lv-start" className="block text-xs font-semibold mb-1">Mulai</label><input id="lv-start" type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="lv-end" className="block text-xs font-semibold mb-1">Selesai</label><input id="lv-end" type="date" required value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="lv-days" className="block text-xs font-semibold mb-1">Jumlah Hari</label><input id="lv-days" type="number" step="0.5" required value={form.days_count} onChange={(e) => setForm({ ...form, days_count: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
          <div><label htmlFor="lv-reason" className="block text-xs font-semibold mb-1">Alasan</label><textarea id="lv-reason" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" rows={2} /></div>
        </form>
      </SlideDrawer>
    </div>
  );
}

export function ShiftCalendarPage() {
  const { hasPermission } = useAuth();
  const [shifts, setShifts] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [sRes, uRes] = await Promise.all([
      apiRequest<any[]>('/schedules'),
      apiRequest<{ branches: any[] }>('/organization/units'),
    ]);
    setShifts(sRes.data);
    setBranches(uRes.data.branches);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleGenerate = async () => {
    const branchId = branches[0]?.id;
    if (!branchId) return;
    const res = await apiRequest<{ draft_count: number; note: string }>('/schedules/generate', {
      method: 'POST',
      body: JSON.stringify({ branch_id: branchId, shift_date: '2026-12-17' }),
    });
    setMsg(`${res.data.draft_count} draft jadwal dibuat. ${res.data.note}`);
    await load();
  };

  return (
    <div>
      <PageHeader
        title="Penjadwalan & Kalender Shift"
        subtitle="Draft penjadwalan otomatis dengan versi jadwal dan kontrol publikasi."
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => setViewMode('weekly')} className={`px-3 py-1.5 rounded text-xs font-semibold ${viewMode === 'weekly' ? 'bg-light-primary text-white' : 'border border-light-outline-variant'}`}>Mingguan</button>
            <button type="button" onClick={() => setViewMode('monthly')} className={`px-3 py-1.5 rounded text-xs font-semibold ${viewMode === 'monthly' ? 'bg-light-primary text-white' : 'border border-light-outline-variant'}`}>Bulanan</button>
            {hasPermission('hr.schedule.manage') && (
              <button type="button" onClick={handleGenerate} className="px-3 py-1.5 rounded bg-light-secondary text-white text-xs font-semibold">
                Buat Draft Shift
              </button>
            )}
          </div>
        }
      />
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Karyawan</th><th className="px-4 py-3">Shift</th><th className="px-4 py-3">Jam</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {shifts.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-mono text-xs">{s.shift_date?.slice(0, 10)}</td>
                <td className="px-4 py-3 font-medium">{s.employee?.full_name}</td>
                <td className="px-4 py-3">{s.shift_code}</td>
                <td className="px-4 py-3 font-mono text-xs">{s.start_time} – {s.end_time}</td>
                <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
