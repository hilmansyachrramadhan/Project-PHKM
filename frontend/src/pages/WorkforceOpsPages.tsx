import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { KpiCard, LoadingSpinner, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function AttendancePage() {
  const { activeTenant, hasPermission } = useAuth();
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
      apiRequest<any[]>('/employees?per_page=100'),
    ]);
    setEvents(attRes.data);
    setEmployees(empRes.data);
    if (!form.employee_id && empRes.data[0]) {
      setForm((f) => ({ ...f, employee_id: String(empRes.data[0].id) }));
    }
  }, [statusFilter, activeTenant?.id]);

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
          <option value="absent">absent</option>
          <option value="leave">leave</option>
        </select>
      </div>
      <div className="mb-4 flex justify-end">
        <select id="leave-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
          <option value="">Semua Status</option>
          <option value="submitted">submitted</option>
          <option value="approved">approved</option>
          <option value="rejected">rejected</option>
          <option value="cancelled">cancelled</option>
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
              <option value="present">present</option><option value="late">late</option><option value="overtime">overtime</option><option value="absent">absent</option><option value="leave">leave</option>
            </select>
          </div>
          <div><label htmlFor="corr-notes" className="block text-xs font-semibold mb-1">Alasan Koreksi</label><input id="corr-notes" required value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm" /></div>
        </form>
      </SlideDrawer>
    </div>
  );
}

export function LeaveManagementPage() {
  const { activeTenant, hasPermission } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [reviewItem, setReviewItem] = useState<any | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ employee_id: '', leave_type_id: '', start_date: '2026-12-28', end_date: '2026-12-29', days_count: '2', reason: '' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const q = statusFilter ? `?status=${statusFilter}` : '';
    const [leaveRes, empRes] = await Promise.all([
      apiRequest<{ requests: any[]; leave_types: any[] }>(`/leaves${q}`),
      apiRequest<any[]>('/employees?per_page=100'),
    ]);
    setRequests(leaveRes.data.requests);
    setLeaveTypes(leaveRes.data.leave_types);
    setEmployees(empRes.data);
    setForm((f) => ({
      ...f,
      employee_id: f.employee_id || String(empRes.data[0]?.id || ''),
      leave_type_id: f.leave_type_id || String(leaveRes.data.leave_types[0]?.id || ''),
    }));
  }, [statusFilter, activeTenant?.id]);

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

      <div className="mb-4 flex justify-end">
        <select id="leave-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
          <option value="">Semua Status</option>
          <option value="submitted">submitted</option>
          <option value="approved">approved</option>
          <option value="rejected">rejected</option>
          <option value="cancelled">cancelled</option>
        </select>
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

interface ScheduleEmployee {
  id: number;
  employee_number: string;
  full_name: string;
  work_pattern: string;
  branch_name?: string | null;
}

interface ScheduleLeave {
  id: number;
  employee_id: number;
  start_date: string;
  end_date: string;
  leave_type_id: number;
  reason?: string | null;
}

interface ScheduleLeaveType {
  id: number;
  code: string;
  name: string;
  annual_quota: number;
  allow_negative: boolean;
}

interface ScheduleResponse {
  employees: ScheduleEmployee[];
  shifts: any[];
  approved_leaves: ScheduleLeave[];
  leave_types?: ScheduleLeaveType[];
}

const WEEKDAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function buildDateRange(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  let cur = startIso;
  while (cur <= endIso && dates.length < 40) {
    dates.push(cur);
    cur = addDaysIso(cur, 1);
  }
  return dates;
}

function monthBounds(monthYm: string): { start: string; end: string } {
  const [y, m] = monthYm.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${monthYm}-01`,
    end: `${monthYm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function shiftMonth(monthYm: string, delta: number): string {
  const [y, m] = monthYm.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return dt.toISOString().slice(0, 7);
}

const HOURS_ONLY = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

const SHIFT_OPTIONS = [
  { code: 'SHF-DAY', label: 'SHF-DAY — Day Office (09:00 – 17:00)', start: '09:00', end: '17:00' },
  { code: 'SHF-MORN', label: 'SHF-MORN — Morning Shift (07:00 – 15:00)', start: '07:00', end: '15:00' },
  { code: 'SHF-AFT', label: 'SHF-AFT — Afternoon Shift (14:00 – 22:00)', start: '14:00', end: '22:00' },
  { code: 'SHF-NIGHT', label: 'SHF-NIGHT — Night Shift (22:00 – 06:00)', start: '22:00', end: '06:00' },
  { code: 'SHF-FLEX', label: 'SHF-FLEX — Flexible Office (08:00 – 16:00)', start: '08:00', end: '16:00' },
  { code: 'SHF-PART', label: 'SHF-PART — Part-Time (10:00 – 16:00)', start: '10:00', end: '16:00' },
  { code: 'Custom', label: 'Custom (Jam Bulat)', start: '08:00', end: '17:00' },
] as const;

const SHIFT_PRESETS: Record<string, { start: string; end: string }> = Object.fromEntries(
  SHIFT_OPTIONS.map((o) => [o.code, { start: o.start, end: o.end }])
);

const LEGACY_SHIFT_CODE_MAP: Record<string, string> = {
  Kantor: 'SHF-DAY',
  Pagi: 'SHF-MORN',
  Siang: 'SHF-AFT',
  Malam: 'SHF-NIGHT',
};

function normalizeShiftCode(code?: string | null, fallback = 'SHF-DAY'): string {
  if (!code) return fallback;
  return LEGACY_SHIFT_CODE_MAP[code] ?? code;
}

function normalizeHourOnly(val?: string | null, fallback = '09:00'): string {
  if (!val) return fallback;
  const hh = Number(String(val).slice(0, 2));
  if (!Number.isFinite(hh) || hh < 0 || hh > 23) return fallback;
  return `${String(hh).padStart(2, '0')}:00`;
}

const WEEKDAY_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

interface WeekendAnalysis {
  total: number;
  weekends: number;
  weekdays: number;
  isSingleDay: boolean;
  clickedDayName: string;
  daySummary: string;
  weekendItems: { date: string; dayName: 'Sabtu' | 'Minggu' }[];
}

function analyzeRangeWeekends(startIso: string, endIso: string): WeekendAnalysis {
  const dates = buildDateRange(startIso, endIso);
  const weekendItems: { date: string; dayName: 'Sabtu' | 'Minggu' }[] = [];
  let hasSabtu = false;
  let hasMinggu = false;
  let clickedDayName = '';

  for (const d of dates) {
    const [y, m, day] = d.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
    if (!clickedDayName) clickedDayName = WEEKDAY_FULL[dow] ?? '';
    if (dow === 6) {
      hasSabtu = true;
      weekendItems.push({ date: d, dayName: 'Sabtu' });
    } else if (dow === 0) {
      hasMinggu = true;
      weekendItems.push({ date: d, dayName: 'Minggu' });
    }
  }

  const daySummary = hasSabtu && hasMinggu ? 'Sabtu & Minggu' : hasSabtu ? 'Sabtu' : 'Minggu';
  return {
    total: dates.length,
    weekends: weekendItems.length,
    weekdays: dates.length - weekendItems.length,
    isSingleDay: dates.length === 1,
    clickedDayName,
    daySummary,
    weekendItems,
  };
}

export function ShiftCalendarPage() {
  const { activeTenant, hasPermission } = useAuth();
  const canManage = hasPermission('hr.schedule.manage');
  const [scheduleData, setScheduleData] = useState<ScheduleResponse>({ employees: [], shifts: [], approved_leaves: [] });
  const [branches, setBranches] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'calendar' | 'list'>('calendar');
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');
  const [weekStart, setWeekStart] = useState('2026-12-14');
  const [selectedMonth, setSelectedMonth] = useState('2026-12');
  const [branchId, setBranchId] = useState('');
  const [workPattern, setWorkPattern] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<{ page: number; per_page: number; total: number }>({ page: 1, per_page: 15, total: 0 });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [showGenerate, setShowGenerate] = useState(false);
  const [genForm, setGenForm] = useState({
    branch_id: '',
    start_date: '2026-12-21',
    end_date: '2026-12-27',
    shift_code: '',
    use_custom_hours: false,
    start_time: '09:00',
    end_time: '17:00',
    status: 'draft' as 'draft' | 'published',
  });

  const [weekendConfirm, setWeekendConfirm] = useState<{
    open: boolean;
    mode: 'generate' | 'edit';
    start_date: string;
    end_date: string;
    targetLabel: string;
    analysis: WeekendAnalysis;
  } | null>(null);

  const [editDrawer, setEditDrawer] = useState<{
    open: boolean;
    employee: ScheduleEmployee | null;
    start_date: string;
    end_date: string;
    action: 'set' | 'off' | 'leave';
    shift_code: string;
    start_time: string;
    end_time: string;
    status: 'draft' | 'published';
    leave_type_id: string;
    leave_status: 'approved' | 'submitted';
    reason: string;
    activeLeave: ScheduleLeave | null;
  }>({
    open: false,
    employee: null,
    start_date: '2026-12-14',
    end_date: '2026-12-14',
    action: 'set',
    shift_code: 'SHF-DAY',
    start_time: '09:00',
    end_time: '17:00',
    status: 'draft',
    leave_type_id: '',
    leave_status: 'approved',
    reason: '',
    activeLeave: null,
  });

  const range = useMemo(() => {
    if (viewMode === 'monthly') {
      return monthBounds(selectedMonth);
    }
    return { start: weekStart, end: addDaysIso(weekStart, 6) };
  }, [viewMode, weekStart, selectedMonth]);

  const dateColumns = useMemo(() => buildDateRange(range.start, range.end), [range.start, range.end]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({
        start_date: range.start,
        end_date: range.end,
        page: String(page),
        per_page: '15',
      });
      if (branchId) qs.set('branch_id', branchId);
      if (workPattern) qs.set('work_pattern', workPattern);
      if (search.trim()) qs.set('search', search.trim());

      const [sRes, uRes] = await Promise.all([
        apiRequest<ScheduleResponse>(`/schedules?${qs.toString()}`),
        apiRequest<{ branches: any[] }>('/organization/units'),
      ]);
      setScheduleData(sRes.data);
      setMeta({
        page: Number(sRes.meta?.page ?? page),
        per_page: Number(sRes.meta?.per_page ?? 15),
        total: Number(sRes.meta?.total ?? sRes.data.employees.length),
      });
      setBranches(uRes.data.branches);
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal memuat jadwal shift');
    } finally {
      setLoading(false);
    }
  }, [range.start, range.end, page, branchId, workPattern, search, activeTenant?.id]);

  useEffect(() => { load(); }, [load]);

  const shiftMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of scheduleData.shifts) {
      const dateKey = String(s.shift_date ?? '').slice(0, 10);
      map.set(`${s.employee_id}:${dateKey}`, s);
    }
    return map;
  }, [scheduleData.shifts]);

  const getApprovedLeave = useCallback((empId: number, dateIso: string): ScheduleLeave | undefined => {
    return scheduleData.approved_leaves.find((lv) => {
      if (lv.employee_id !== empId) return false;
      const start = String(lv.start_date ?? '').slice(0, 10);
      const end = String(lv.end_date ?? '').slice(0, 10);
      return dateIso >= start && dateIso <= end;
    });
  }, [scheduleData.approved_leaves]);

  const syncCalendarToRange = useCallback((startIso: string, endIso: string) => {
    const daysCount = buildDateRange(startIso, endIso).length;
    if (daysCount > 7) {
      setViewMode('monthly');
      setSelectedMonth(startIso.slice(0, 7));
    } else if (startIso < range.start || startIso > range.end) {
      setViewMode('weekly');
      setWeekStart(startIso);
    }
  }, [range.start, range.end]);

  const openGenerateDrawer = () => {
    const nextWeekStart = addDaysIso(weekStart, 7);
    const nextMonth = monthBounds(shiftMonth(selectedMonth, 1));
    setGenForm({
      branch_id: String(branchId || branches[0]?.id || ''),
      start_date: viewMode === 'monthly' ? nextMonth.start : nextWeekStart,
      end_date: viewMode === 'monthly' ? nextMonth.end : addDaysIso(nextWeekStart, 6),
      shift_code: '',
      use_custom_hours: false,
      start_time: '09:00',
      end_time: '17:00',
      status: 'draft',
    });
    setShowGenerate(true);
  };

  const applyGenPreset = (preset: 'this_week' | 'next_week' | 'this_month' | 'next_month') => {
    if (preset === 'this_week') {
      setGenForm((f) => ({ ...f, start_date: weekStart, end_date: addDaysIso(weekStart, 6) }));
    } else if (preset === 'next_week') {
      const s = addDaysIso(weekStart, 7);
      setGenForm((f) => ({ ...f, start_date: s, end_date: addDaysIso(s, 6) }));
    } else if (preset === 'this_month') {
      const mb = monthBounds(selectedMonth);
      setGenForm((f) => ({ ...f, start_date: mb.start, end_date: mb.end }));
    } else {
      const mb = monthBounds(shiftMonth(selectedMonth, 1));
      setGenForm((f) => ({ ...f, start_date: mb.start, end_date: mb.end }));
    }
  };

  const submitGenerate = async (skipWeekends?: boolean) => {
    const targetBranch = Number(genForm.branch_id || branchId || branches[0]?.id);
    if (!targetBranch) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const payload: Record<string, any> = {
        branch_id: targetBranch,
        start_date: genForm.start_date,
        end_date: genForm.end_date || genForm.start_date,
        status: genForm.status,
      };
      if (skipWeekends !== undefined) payload.skip_weekends = skipWeekends;
      if (genForm.shift_code) payload.shift_code = genForm.shift_code;
      if (genForm.use_custom_hours) {
        payload.start_time = genForm.start_time;
        payload.end_time = genForm.end_time;
      }

      const res = await apiRequest<{ draft_count: number; start_date: string; end_date: string; note: string }>('/schedules/generate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setWeekendConfirm(null);
      setShowGenerate(false);
      setMsg(`${res.data.draft_count} jadwal dibuat (${res.data.start_date} s.d. ${res.data.end_date}). ${res.data.note}`);
      syncCalendarToRange(res.data.start_date, res.data.end_date);
      await load();
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal membuat jadwal');
    } finally {
      setSaving(false);
    }
  };

  const openWeekendConfirmIfNeeded = (
    mode: 'generate' | 'edit',
    startDate: string,
    endDate: string,
    targetLabel: string
  ): boolean => {
    const analysis = analyzeRangeWeekends(startDate, endDate);
    if (analysis.weekends === 0) return false;
    setWeekendConfirm({ open: true, mode, start_date: startDate, end_date: endDate, targetLabel, analysis });
    return true;
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const endDate = genForm.end_date || genForm.start_date;
    const branchName = branches.find((b) => String(b.id) === String(genForm.branch_id || branchId || branches[0]?.id))?.name ?? 'cabang terpilih';
    const shiftDesc = genForm.use_custom_hours
      ? `${genForm.shift_code || 'otomatis'} (${genForm.start_time}–${genForm.end_time})`
      : (genForm.shift_code || 'jadwal otomatis');
    if (openWeekendConfirmIfNeeded('generate', genForm.start_date, endDate, `${shiftDesc} untuk ${branchName}`)) {
      return;
    }
    await submitGenerate(false);
  };

  const openCellEditor = (emp: ScheduleEmployee, dateIso: string, existingShift?: any, existingLeave?: ScheduleLeave) => {
    if (!canManage) return;
    const isOff = existingShift?.shift_code === 'LIBUR';
    const defaultCode = isOff
      ? (emp.work_pattern === 'fixed' ? 'SHF-DAY' : 'SHF-MORN')
      : normalizeShiftCode(existingShift?.shift_code, emp.work_pattern === 'fixed' ? 'SHF-DAY' : 'SHF-MORN');
    const preset = SHIFT_PRESETS[defaultCode] ?? SHIFT_PRESETS.Custom;
    const defaultLeaveType = String(existingLeave?.leave_type_id ?? scheduleData.leave_types?.[0]?.id ?? '');
    setEditDrawer({
      open: true,
      employee: emp,
      start_date: existingLeave ? String(existingLeave.start_date).slice(0, 10) : dateIso,
      end_date: existingLeave ? String(existingLeave.end_date).slice(0, 10) : dateIso,
      action: existingLeave ? 'leave' : isOff ? 'off' : 'set',
      shift_code: defaultCode,
      start_time: normalizeHourOnly(existingShift?.start_time, preset.start),
      end_time: normalizeHourOnly(existingShift?.end_time, preset.end),
      status: existingShift?.status === 'published' ? 'published' : isOff ? 'published' : 'draft',
      leave_type_id: defaultLeaveType,
      leave_status: 'approved',
      reason: existingLeave?.reason ?? '',
      activeLeave: existingLeave ?? null,
    });
  };

  const handleCancelLeave = async () => {
    if (!editDrawer.employee || !editDrawer.activeLeave) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await apiRequest('/schedules/upsert', {
        method: 'POST',
        body: JSON.stringify({
          employee_id: editDrawer.employee.id,
          start_date: editDrawer.start_date,
          action: 'cancel_leave',
          leave_request_id: editDrawer.activeLeave.id,
        }),
      });
      setEditDrawer((d) => ({ ...d, open: false, activeLeave: null }));
      setMsg(`Cuti ${editDrawer.employee.full_name} dibatalkan.`);
      await load();
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal membatalkan cuti');
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (skipWeekends: boolean) => {
    if (!editDrawer.employee) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const payload: Record<string, any> = {
        employee_id: editDrawer.employee.id,
        start_date: editDrawer.start_date,
        end_date: editDrawer.end_date || editDrawer.start_date,
        action: editDrawer.action,
        skip_weekends: skipWeekends,
      };
      if (editDrawer.action === 'set') {
        payload.shift_code = editDrawer.shift_code;
        payload.start_time = editDrawer.start_time;
        payload.end_time = editDrawer.end_time;
        payload.status = editDrawer.status;
      } else if (editDrawer.action === 'off') {
        payload.status = editDrawer.status;
      } else if (editDrawer.action === 'leave') {
        payload.leave_type_id = Number(editDrawer.leave_type_id);
        payload.leave_status = editDrawer.leave_status;
        payload.reason = editDrawer.reason;
      }

      const res = await apiRequest<{ affected_days: number; start_date: string; end_date: string; action: string }>('/schedules/upsert', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setWeekendConfirm(null);
      setEditDrawer((d) => ({ ...d, open: false }));
      const actionLabel = editDrawer.action === 'off' ? 'ditandai LIBUR' : editDrawer.action === 'leave' ? 'diset Cuti' : 'diperbarui';
      setMsg(`Jadwal ${editDrawer.employee.full_name} ${actionLabel} (${res.data.affected_days} hari: ${res.data.start_date} s.d. ${res.data.end_date}).`);
      syncCalendarToRange(res.data.start_date, res.data.end_date);
      await load();
    } catch (e: any) {
      setErr(e?.message ?? 'Gagal menyimpan perubahan jadwal');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editDrawer.employee) return;
    const endDate = editDrawer.end_date || editDrawer.start_date;
    if (editDrawer.action === 'set') {
      const targetLabel = `${editDrawer.employee.full_name} (${editDrawer.shift_code} ${editDrawer.start_time}–${editDrawer.end_time})`;
      if (openWeekendConfirmIfNeeded('edit', editDrawer.start_date, endDate, targetLabel)) {
        return;
      }
    }
    await submitEdit(false);
  };

  const handlePublish = async () => {
    const targetBranch = Number(branchId || branches[0]?.id);
    if (!targetBranch) return;
    setMsg(null);
    const res = await apiRequest<{ published_count: number }>('/schedules/publish', {
      method: 'POST',
      body: JSON.stringify({ branch_id: targetBranch }),
    });
    setMsg(`${res.data.published_count} draft shift dipublikasikan.`);
    await load();
  };

  const totalPages = Math.max(1, Math.ceil(meta.total / meta.per_page));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Penjadwalan & Kalender Shift"
        subtitle="Tampilan kalender shift per karyawan (Mingguan & Bulanan) dan daftar jadwal operasional."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { setViewMode('weekly'); setPage(1); }}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${viewMode === 'weekly' ? 'bg-light-primary text-white' : 'border border-light-outline-variant bg-white'}`}
            >
              Mingguan
            </button>
            <button
              type="button"
              onClick={() => { setViewMode('monthly'); setPage(1); }}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${viewMode === 'monthly' ? 'bg-light-primary text-white' : 'border border-light-outline-variant bg-white'}`}
            >
              Bulanan
            </button>
            {canManage && (
              <button type="button" onClick={openGenerateDrawer} className="px-3 py-1.5 rounded bg-light-secondary text-white text-xs font-semibold">
                Buat Jadwal
              </button>
            )}
            {hasPermission('hr.schedule.publish') && (
              <button type="button" onClick={handlePublish} className="px-3 py-1.5 rounded border border-light-primary text-light-primary text-xs font-semibold bg-white">
                Publikasikan Draft
              </button>
            )}
          </div>
        }
      />

      {msg && <div className="p-3 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
      {err && <div className="p-3 rounded bg-rose-100 text-rose-800 text-sm">{err}</div>}

      {/* Tabs + Period & Filter Bar */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
          <div className="flex gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'calendar'}
              onClick={() => setActiveTab('calendar')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${activeTab === 'calendar' ? 'bg-light-primary text-white' : 'bg-light-surface-container-low text-light-on-surface-variant'}`}
            >
              Kalender Shift
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${activeTab === 'list' ? 'bg-light-primary text-white' : 'bg-light-surface-container-low text-light-on-surface-variant'}`}
            >
              Daftar Jadwal ({scheduleData.shifts.length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {viewMode === 'weekly' ? (
              <>
                <button type="button" onClick={() => setWeekStart(addDaysIso(weekStart, -7))} className="px-2.5 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low">
                  ← Minggu
                </button>
                <span className="font-mono font-semibold px-2">{range.start} s.d. {range.end}</span>
                <button type="button" onClick={() => setWeekStart(addDaysIso(weekStart, 7))} className="px-2.5 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low">
                  Minggu →
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))} className="px-2.5 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low">
                  ← Bulan
                </button>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                  className="px-2 py-1 border border-light-outline-variant rounded font-mono text-xs"
                />
                <button type="button" onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))} className="px-2.5 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low">
                  Bulan →
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchId}
              onChange={(e) => { setBranchId(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 border border-light-outline-variant rounded text-xs bg-white"
            >
              <option value="">Semua Cabang ({branches.length})</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>

            <select
              value={workPattern}
              onChange={(e) => { setWorkPattern(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 border border-light-outline-variant rounded text-xs bg-white"
            >
              <option value="">Semua Pola Kerja</option>
              <option value="shift">Non-Office (Shift)</option>
              <option value="fixed">Office (Fixed)</option>
            </select>

            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Cari nama / NIK karyawan..."
              className="px-2.5 py-1.5 border border-light-outline-variant rounded text-xs w-52 bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" /> Masuk / Shift
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-rose-500 inline-block" /> Libur (Non-Office / Set Libur)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-orange-400 inline-block" /> Cuti Disetujui
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-slate-300 inline-block" /> Akhir Pekan Office
            </span>
          </div>
        </div>
      </div>

      {activeTab === 'calendar' ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-light-surface-container-low text-light-on-surface-variant">
              <tr>
                <th className="px-3 py-2.5 sticky left-0 z-10 bg-light-surface-container-low border-r border-light-outline-variant min-w-[200px]">
                  Karyawan ({meta.total})
                </th>
                {dateColumns.map((d) => {
                  const [y, m, day] = d.split('-').map(Number);
                  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
                  const isWeekend = dow === 0 || dow === 6;
                  return (
                    <th
                      key={d}
                      className={`px-1.5 py-2 text-center border-l border-light-outline-variant min-w-[54px] ${isWeekend ? 'bg-slate-100/80' : ''}`}
                    >
                      <div className="font-semibold">{WEEKDAY_SHORT[dow]}</div>
                      <div className="font-mono text-[10px]">{viewMode === 'monthly' ? String(day).padStart(2, '0') : d.slice(5)}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {loading && scheduleData.employees.length === 0 ? (
                <tr>
                  <td colSpan={dateColumns.length + 1} className="px-4 py-8 text-center text-light-on-surface-variant">
                    <div className="inline-flex items-center gap-2.5">
                      <LoadingSpinner size="sm" />
                      <span>Memuat kalender shift...</span>
                    </div>
                  </td>
                </tr>
              ) : scheduleData.employees.length === 0 ? (
                <tr><td colSpan={dateColumns.length + 1} className="px-4 py-6 text-center text-light-on-surface-variant">Tidak ada karyawan yang sesuai filter.</td></tr>
              ) : (
                scheduleData.employees.map((emp) => {
                  const isNonOffice = emp.work_pattern !== 'fixed';
                  return (
                    <tr key={emp.id} className="hover:bg-light-surface-container-low/40">
                      <td className="px-3 py-2 sticky left-0 z-10 bg-white border-r border-light-outline-variant">
                        <div className="font-medium text-light-on-surface truncate max-w-[190px]">{emp.full_name}</div>
                        <div className="text-[10px] text-light-on-surface-variant flex items-center gap-1.5">
                          <span className="font-mono">{emp.employee_number}</span>
                          <span>•</span>
                          <span>{isNonOffice ? 'Non-Office' : 'Office'}</span>
                        </div>
                      </td>
                      {dateColumns.map((d) => {
                        const [y, m, day] = d.split('-').map(Number);
                        const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
                        const leaveObj = getApprovedLeave(emp.id, d);
                        const shift = shiftMap.get(`${emp.id}:${d}`);

                        if (leaveObj) {
                          return (
                            <td key={d} className="p-1 border-l border-light-outline-variant text-center">
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => openCellEditor(emp, d, undefined, leaveObj)}
                                title={`${emp.full_name} • ${d}: Cuti disetujui (${leaveObj.reason ?? '-'})${canManage ? ' — klik untuk kelola' : ''}`}
                                className={`w-full rounded py-1 px-1 bg-orange-100 border border-orange-300 text-orange-900 font-semibold text-[10px] ${canManage ? 'hover:ring-2 hover:ring-light-primary cursor-pointer' : ''}`}
                              >
                                Cuti
                              </button>
                            </td>
                          );
                        }
                        if (shift?.shift_code === 'LIBUR') {
                          return (
                            <td key={d} className="p-1 border-l border-light-outline-variant text-center">
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => openCellEditor(emp, d, shift)}
                                title={`${emp.full_name} • ${d}: LIBUR terjadwal (${shift.status})${canManage ? ' — klik untuk edit' : ''}`}
                                className={`w-full rounded py-1 px-1 bg-rose-100 border border-rose-300 text-rose-900 font-semibold text-[10px] ${canManage ? 'hover:ring-2 hover:ring-light-primary cursor-pointer' : ''}`}
                              >
                                Libur
                              </button>
                            </td>
                          );
                        }
                        if (shift) {
                          return (
                            <td key={d} className="p-1 border-l border-light-outline-variant text-center">
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => openCellEditor(emp, d, shift)}
                                title={`${emp.full_name} • ${d}: ${normalizeShiftCode(shift.shift_code)} (${shift.start_time}-${shift.end_time}, ${shift.status})${canManage ? ' — klik untuk edit' : ''}`}
                                className={`w-full rounded py-1 px-1 bg-emerald-100 border border-emerald-300 text-emerald-900 font-semibold text-[10px] truncate ${canManage ? 'hover:ring-2 hover:ring-light-primary cursor-pointer' : ''}`}
                              >
                                {normalizeShiftCode(shift.shift_code)}
                              </button>
                            </td>
                          );
                        }
                        if (isNonOffice) {
                          return (
                            <td key={d} className="p-1 border-l border-light-outline-variant text-center">
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => openCellEditor(emp, d)}
                                title={`${emp.full_name} • ${d}: Libur non-office${canManage ? ' — klik untuk atur shift' : ''}`}
                                className={`w-full rounded py-1 px-1 bg-rose-100 border border-rose-300 text-rose-900 font-semibold text-[10px] ${canManage ? 'hover:ring-2 hover:ring-light-primary cursor-pointer' : ''}`}
                              >
                                Libur
                              </button>
                            </td>
                          );
                        }
                        const isWeekend = dow === 0 || dow === 6;
                        return (
                          <td key={d} className="p-1 border-l border-light-outline-variant text-center">
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() => openCellEditor(emp, d)}
                              title={`${emp.full_name} • ${d}: ${isWeekend ? 'Akhir Pekan Office' : 'Belum terjadwal'}${canManage ? ' — klik untuk atur shift' : ''}`}
                              className={`w-full rounded py-1 px-1 text-[10px] ${isWeekend ? 'bg-slate-100 border border-slate-200 text-slate-500' : 'text-light-on-surface-variant'} ${canManage ? 'hover:ring-2 hover:ring-light-primary cursor-pointer' : ''}`}
                            >
                              {isWeekend ? 'Wknd' : '—'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Karyawan</th><th className="px-4 py-3">Pola</th><th className="px-4 py-3">Shift</th><th className="px-4 py-3">Jam</th><th className="px-4 py-3">Status</th>{canManage && <th className="px-4 py-3">Aksi</th>}</tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {scheduleData.shifts.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs">{String(s.shift_date ?? '').slice(0, 10)}</td>
                  <td className="px-4 py-3 font-medium">{s.employee?.full_name}</td>
                  <td className="px-4 py-3 text-xs">{s.employee?.work_pattern === 'fixed' ? 'Office' : 'Non-Office'}</td>
                  <td className="px-4 py-3">{normalizeShiftCode(s.shift_code)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.shift_code === 'LIBUR' ? 'Libur' : `${s.start_time} – ${s.end_time}`}</td>
                  <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                  {canManage && (
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openCellEditor(
                          { id: s.employee_id, employee_number: s.employee?.employee_number ?? '', full_name: s.employee?.full_name ?? '', work_pattern: s.employee?.work_pattern ?? 'shift' },
                          String(s.shift_date ?? '').slice(0, 10),
                          s
                        )}
                        className="px-2.5 py-1 rounded border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low"
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Bar */}
      <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
        <span>Halaman {meta.page} dari {totalPages} • Total {meta.total} karyawan dalam scope</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-white disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-white disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      </div>

      {/* Drawer Buat Jadwal Terhubung Tanggal */}
      <SlideDrawer
        open={showGenerate}
        title="Buat Jadwal Otomatis"
        subtitle="Mingguan / Bulanan Terhubung Tanggal"
        onClose={() => setShowGenerate(false)}
      >
        <form onSubmit={handleGenerate} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1">Cabang Target</label>
            <select
              value={genForm.branch_id}
              onChange={(e) => setGenForm((f) => ({ ...f, branch_id: e.target.value }))}
              className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
              required
            >
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs font-semibold mb-1.5">Pilih Periode Cepat (Terhubung Kalender)</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button type="button" onClick={() => applyGenPreset('this_week')} className="px-2.5 py-1.5 border border-light-outline-variant rounded hover:bg-light-surface-container-low">Minggu Ini</button>
              <button type="button" onClick={() => applyGenPreset('next_week')} className="px-2.5 py-1.5 border border-light-outline-variant rounded hover:bg-light-surface-container-low font-semibold text-light-primary">Minggu Depan</button>
              <button type="button" onClick={() => applyGenPreset('this_month')} className="px-2.5 py-1.5 border border-light-outline-variant rounded hover:bg-light-surface-container-low">Bulan Ini</button>
              <button type="button" onClick={() => applyGenPreset('next_month')} className="px-2.5 py-1.5 border border-light-outline-variant rounded hover:bg-light-surface-container-low font-semibold text-light-primary">Bulan Depan</button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Tanggal Mulai</label>
              <input
                type="date"
                value={genForm.start_date}
                onChange={(e) => setGenForm((f) => ({ ...f, start_date: e.target.value, end_date: e.target.value > f.end_date ? e.target.value : f.end_date }))}
                className="w-full px-2.5 py-2 border border-light-outline-variant rounded text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tanggal Selesai (Maks 31 Hari)</label>
              <input
                type="date"
                value={genForm.end_date}
                min={genForm.start_date}
                onChange={(e) => setGenForm((f) => ({ ...f, end_date: e.target.value }))}
                className="w-full px-2.5 py-2 border border-light-outline-variant rounded text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Kode Shift (Opsional)</label>
            <select
              value={genForm.shift_code}
              onChange={(e) => {
                const code = e.target.value;
                const p = SHIFT_PRESETS[code];
                setGenForm((f) => ({
                  ...f,
                  shift_code: code,
                  start_time: p ? p.start : f.start_time,
                  end_time: p ? p.end : f.end_time,
                }));
              }}
              className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
            >
              <option value="">Otomatis (SHF-DAY / SHF-MORN / SHF-AFT)</option>
              {SHIFT_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>{o.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Status</label>
            <select
              value={genForm.status}
              onChange={(e) => setGenForm((f) => ({ ...f, status: e.target.value === 'published' ? 'published' : 'draft' }))}
              className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={genForm.use_custom_hours}
              onChange={(e) => setGenForm((f) => ({ ...f, use_custom_hours: e.target.checked }))}
            />
            <span>Tentukan jam kerja seragam (khusus jam bulat, tanpa menit)</span>
          </label>

          {genForm.use_custom_hours && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded bg-light-surface-container-low border border-light-outline-variant">
              <div>
                <label className="block text-xs font-semibold mb-1">Jam Mulai</label>
                <select
                  value={genForm.start_time}
                  onChange={(e) => setGenForm((f) => ({ ...f, start_time: e.target.value }))}
                  className="w-full px-2.5 py-2 border border-light-outline-variant rounded bg-white text-xs font-mono"
                >
                  {HOURS_ONLY.map((h) => (
                    <option key={h} value={h}>Jam {h.slice(0, 2)} ({h})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Sampai Jam</label>
                <select
                  value={genForm.end_time}
                  onChange={(e) => setGenForm((f) => ({ ...f, end_time: e.target.value }))}
                  className="w-full px-2.5 py-2 border border-light-outline-variant rounded bg-white text-xs font-mono"
                >
                  {HOURS_ONLY.map((h) => (
                    <option key={h} value={h}>Jam {h.slice(0, 2)} ({h})</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowGenerate(false)} className="px-3 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Generate Draft'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Drawer Edit / Set Jadwal Karyawan */}
      <SlideDrawer
        open={editDrawer.open}
        title="Edit / Set Jadwal Karyawan"
        subtitle={editDrawer.employee ? `${editDrawer.employee.full_name} (${editDrawer.employee.employee_number})` : undefined}
        onClose={() => setEditDrawer((d) => ({ ...d, open: false }))}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4 text-sm">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setEditDrawer((d) => ({ ...d, action: 'set' }))}
              className={`py-2 rounded font-semibold border ${editDrawer.action === 'set' ? 'bg-emerald-100 border-emerald-400 text-emerald-900' : 'border-light-outline-variant bg-white'}`}
            >
              Atur Shift
            </button>
            <button
              type="button"
              onClick={() => setEditDrawer((d) => ({ ...d, action: 'off', status: 'published' }))}
              className={`py-2 rounded font-semibold border ${editDrawer.action === 'off' ? 'bg-rose-100 border-rose-400 text-rose-900' : 'border-light-outline-variant bg-white'}`}
            >
              Set Libur
            </button>
            <button
              type="button"
              onClick={() => setEditDrawer((d) => ({ ...d, action: 'leave', leave_type_id: d.leave_type_id || String(scheduleData.leave_types?.[0]?.id ?? '') }))}
              className={`py-2 rounded font-semibold border ${editDrawer.action === 'leave' ? 'bg-orange-100 border-orange-400 text-orange-900' : 'border-light-outline-variant bg-white'}`}
            >
              Set Cuti
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Tanggal Mulai</label>
              <input
                type="date"
                value={editDrawer.start_date}
                onChange={(e) => setEditDrawer((d) => ({ ...d, start_date: e.target.value, end_date: e.target.value > d.end_date ? e.target.value : d.end_date }))}
                className="w-full px-2.5 py-2 border border-light-outline-variant rounded text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Sampai Tanggal</label>
              <input
                type="date"
                value={editDrawer.end_date}
                min={editDrawer.start_date}
                onChange={(e) => setEditDrawer((d) => ({ ...d, end_date: e.target.value }))}
                className="w-full px-2.5 py-2 border border-light-outline-variant rounded text-xs"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setEditDrawer((d) => ({ ...d, end_date: d.start_date }))}
              className="px-2 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low"
            >
              1 Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setEditDrawer((d) => ({ ...d, end_date: addDaysIso(d.start_date, 6) }))}
              className="px-2 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low"
            >
              +7 Hari
            </button>
            <button
              type="button"
              onClick={() => {
                const s = addDaysIso(weekStart, 7);
                setEditDrawer((d) => ({ ...d, start_date: s, end_date: addDaysIso(s, 6) }));
              }}
              className="px-2 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low"
            >
              Minggu Depan
            </button>
            <button
              type="button"
              onClick={() => {
                const mb = monthBounds(shiftMonth(selectedMonth, 1));
                setEditDrawer((d) => ({ ...d, start_date: mb.start, end_date: mb.end }));
              }}
              className="px-2 py-1 border border-light-outline-variant rounded hover:bg-light-surface-container-low"
            >
              Bulan Depan
            </button>
          </div>

          {editDrawer.action === 'set' && (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1">Kode Shift</label>
                <select
                  value={editDrawer.shift_code}
                  onChange={(e) => {
                    const code = e.target.value;
                    const p = SHIFT_PRESETS[code] ?? SHIFT_PRESETS.Custom;
                    setEditDrawer((d) => ({ ...d, shift_code: code, start_time: p.start, end_time: p.end }));
                  }}
                  className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
                >
                  {SHIFT_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded bg-light-surface-container-low border border-light-outline-variant">
                <div>
                  <label className="block text-xs font-semibold mb-1">Jam Mulai (Jam Saja)</label>
                  <select
                    value={editDrawer.start_time}
                    onChange={(e) => setEditDrawer((d) => ({ ...d, start_time: e.target.value }))}
                    className="w-full px-2.5 py-2 border border-light-outline-variant rounded bg-white text-xs font-mono"
                  >
                    {HOURS_ONLY.map((h) => (
                      <option key={h} value={h}>Jam {h.slice(0, 2)} ({h})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Sampai Jam (Jam Saja)</label>
                  <select
                    value={editDrawer.end_time}
                    onChange={(e) => setEditDrawer((d) => ({ ...d, end_time: e.target.value }))}
                    className="w-full px-2.5 py-2 border border-light-outline-variant rounded bg-white text-xs font-mono"
                  >
                    {HOURS_ONLY.map((h) => (
                      <option key={h} value={h}>Jam {h.slice(0, 2)} ({h})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={editDrawer.status}
                  onChange={(e) => setEditDrawer((d) => ({ ...d, status: e.target.value === 'published' ? 'published' : 'draft' }))}
                  className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </div>
            </>
          )}

          {editDrawer.action === 'off' && (
            <div className="space-y-3 p-3 rounded bg-rose-50/70 border border-rose-200">
              <div className="text-xs text-rose-900 font-medium">
                Pengaturan Set Libur: tanggal terpilih akan ditandai eksplisit sebagai <span className="font-mono font-bold">LIBUR</span> di Kalender &amp; Daftar Jadwal (Office maupun Non-Office).
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status Penanda Libur</label>
                <select
                  value={editDrawer.status}
                  onChange={(e) => setEditDrawer((d) => ({ ...d, status: e.target.value === 'published' ? 'published' : 'draft' }))}
                  className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
                >
                  <option value="published">Published (Langsung Merah di Kalender)</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>
          )}

          {editDrawer.action === 'leave' && (
            <div className="space-y-3 p-3 rounded bg-orange-50/70 border border-orange-200">
              {editDrawer.activeLeave && (
                <div className="p-2.5 rounded bg-white border border-orange-300 text-xs space-y-2">
                  <div className="font-semibold text-orange-900">
                    Cuti Aktif ({String(editDrawer.activeLeave.start_date).slice(0, 10)} s.d. {String(editDrawer.activeLeave.end_date).slice(0, 10)})
                  </div>
                  <div className="text-light-on-surface-variant">{editDrawer.activeLeave.reason || '-'}</div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCancelLeave}
                    className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold text-[11px]"
                  >
                    Batalkan Cuti Ini
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Jenis Cuti</label>
                <select
                  value={editDrawer.leave_type_id}
                  onChange={(e) => setEditDrawer((d) => ({ ...d, leave_type_id: e.target.value }))}
                  className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
                  required
                >
                  {(scheduleData.leave_types ?? []).map((lt) => (
                    <option key={lt.id} value={String(lt.id)}>{lt.name} (Kuota {lt.annual_quota}h)</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Status Cuti</label>
                <select
                  value={editDrawer.leave_status}
                  onChange={(e) => setEditDrawer((d) => ({ ...d, leave_status: e.target.value === 'submitted' ? 'submitted' : 'approved' }))}
                  className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-sm"
                >
                  <option value="approved">Disetujui (Langsung Oranye di Kalender)</option>
                  <option value="submitted">Menunggu Persetujuan (Submitted)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Alasan / Catatan Cuti</label>
                <input
                  type="text"
                  value={editDrawer.reason}
                  onChange={(e) => setEditDrawer((d) => ({ ...d, reason: e.target.value }))}
                  placeholder="Contoh: Cuti tahunan / Izin keluarga"
                  className="w-full px-3 py-2 border border-light-outline-variant rounded bg-white text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditDrawer((d) => ({ ...d, open: false }))} className="px-3 py-2 rounded border border-light-outline-variant text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Pop-up Konfirmasi Akhir Pekan (Sesuai Hari & Tanggal Submit) */}
      {weekendConfirm?.open && (() => {
        const { analysis, start_date, end_date, targetLabel, mode } = weekendConfirm;
        const previewDates = analysis.weekendItems
          .slice(0, 4)
          .map((item) => `${item.dayName} ${item.date}`)
          .join(', ');
        const extraCount = analysis.weekendItems.length > 4 ? `, +${analysis.weekendItems.length - 4} tanggal lainnya` : '';

        return (
          <div
            className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => !saving && setWeekendConfirm(null)}
          >
            <div
              className="bg-white border border-light-outline-variant rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <h3 className="text-base font-semibold text-light-on-surface">
                  {analysis.isSingleDay
                    ? `Konfirmasi Penjadwalan Hari ${analysis.clickedDayName}`
                    : `Konfirmasi Penjadwalan ${analysis.daySummary}`}
                </h3>
                {analysis.isSingleDay ? (
                  <p className="text-xs text-light-on-surface-variant mt-1.5 leading-relaxed">
                    Tanggal yang akan disubmit adalah hari{' '}
                    <span className="font-semibold text-rose-700">{analysis.clickedDayName}</span>{' '}
                    (<span className="font-mono font-semibold">{start_date}</span>). Apakah Anda yakin ingin menjadwalkan{' '}
                    <span className="font-medium text-light-on-surface">{targetLabel}</span> pada tanggal tersebut?
                  </p>
                ) : (
                  <p className="text-xs text-light-on-surface-variant mt-1.5 leading-relaxed">
                    Rentang tanggal submit <span className="font-mono font-semibold">{start_date}</span> s.d.{' '}
                    <span className="font-mono font-semibold">{end_date}</span> untuk{' '}
                    <span className="font-medium text-light-on-surface">{targetLabel}</span> melewati hari{' '}
                    <span className="font-semibold text-rose-700">{analysis.daySummary}</span> ({previewDates}
                    {extraCount}). Apakah Anda yakin ingin menjadwalkan pada tanggal tersebut?
                  </p>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setWeekendConfirm(null)}
                  className="px-3 py-2 rounded border border-light-outline-variant text-xs font-semibold bg-white"
                >
                  Batal
                </button>
                {analysis.weekdays > 0 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => (mode === 'generate' ? submitGenerate(true) : submitEdit(true))}
                    className="px-3 py-2 rounded border border-light-primary text-light-primary text-xs font-semibold bg-white"
                  >
                    Lewati {analysis.daySummary}
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => (mode === 'generate' ? submitGenerate(false) : submitEdit(false))}
                  className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold"
                >
                  {saving
                    ? 'Menyimpan...'
                    : analysis.isSingleDay
                      ? `Ya, Jadwalkan Hari ${analysis.clickedDayName}`
                      : 'Ya, Jadwalkan Semua'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
