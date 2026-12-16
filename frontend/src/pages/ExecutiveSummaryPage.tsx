import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DataLoadFrame, KpiCard, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { formatIdr, useApiQuery } from '../lib/api';

interface BranchSummary {
  id: number;
  code: string;
  name: string;
  city: string;
  region: string;
  kpi_score: string;
  employees_count: number;
  attendance_rate?: number;
  late_count?: number;
  overtime_hours?: number;
  operating_cost_idr?: number | null;
}

interface ExecutiveData {
  period?: { key: string; label: string };
  kpis: {
    total_employees: number;
    active_employees: number;
    active_ratio_pct?: number;
    attendance_rate: number;
    total_overtime_hours: number;
    latest_payroll_gross: string | null;
    latest_payroll_status: string;
    branch_count: number;
    regions_count?: number;
    avg_branch_kpi?: number;
    total_retail_sales_idr?: number;
    approved_overtime_hours?: number;
    avg_performance_score?: number;
  };
  charts?: {
    workforce_growth: { month: string; permanent: number; shift_contract: number }[];
    performance_trend: { month: string; actual: number; target: number }[];
    payroll_trend: {
      restricted: boolean;
      series: { month: string; base_salary: number; allowances: number; overtime_pay: number }[];
    };
    attendance_breakdown: {
      rate_pct: number;
      total_events: number;
      on_time: number;
      leave: number;
      late: number;
      absent: number;
    };
  };
  health_indicators?: {
    retention_pct: number;
    turnover_pct: number;
    overtime_ratio_pct: number;
    training_compliance_pct: number;
    shift_coverage_pct: number;
  };
  insights?: {
    restricted: boolean;
    items: {
      badge: string;
      tone: 'error' | 'warning' | 'cyan';
      period: string;
      title: string;
      summary: string;
      confidence: string;
      action_label: string;
      branch_id?: number | null;
      link?: string;
      detail: string;
    }[];
  };
  branches: BranchSummary[];
  metadata: { source: string; refreshed_at: string; note: string };
}

function buildPolyline(values: number[], minY = 4, maxY = 20): string {
  if (values.length === 0) return '2,12 62,12';
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1e-6, maxVal - minVal);
  return values
    .map((v, i) => {
      const x = values.length === 1 ? 32 : 2 + (i / (values.length - 1)) * 60;
      const y = maxY - ((v - minVal) / span) * (maxY - minY);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function formatCompactIdr(num: number | string | null | undefined): string {
  if (num === null || num === undefined) return 'Terbatas RBAC';
  const val = typeof num === 'string' ? parseFloat(num) : num;
  if (Number.isNaN(val)) return '-';
  if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  if (val >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)} jt`;
  return formatIdr(val);
}

export function ExecutiveSummaryPage() {
  const { user, activeTenant, hasPermission, allTenantsMode, scopeKey, tenants } = useAuth();
  const [period, setPeriod] = useState<'2026-12' | '2026-11' | 'Q4_2026' | 'YTD_2026'>('2026-12');
  const [filterTab, setFilterTab] = useState<'all' | 'attention'>('all');
  const [search, setSearch] = useState('');
  const [selectedDrawer, setSelectedDrawer] = useState<{ title: string; subtitle: string; desc: string; branchId?: number | null } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'pdf' | 'csv'>('csv');

  const { data, loading, error } = useApiQuery<ExecutiveData>(
    `/analytics/executive?period=${encodeURIComponent(period)}`,
    scopeKey,
  );

  const branches = (data?.branches || []).filter((b) => {
    if (filterTab === 'attention' && parseFloat(b.kpi_score) >= 85) return false;
    if (search && !`${b.name} ${b.city} ${b.code} ${b.region}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleExport = () => {
    if (!data) return;
    if (exportFormat === 'pdf') {
      setExportOpen(false);
      window.print();
      return;
    }
    const headers = ['Kode', 'Cabang', 'Kota', 'Wilayah', 'Karyawan', 'Skor KPI', 'Kehadiran %', 'Jam Lembur'];
    if (hasPermission('finance.payroll.view')) headers.push('Biaya Operasional IDR');
    const lines = [
      headers.join(','),
      ...branches.map((b) => {
        const cols = [
          b.code,
          `"${b.name}"`,
          `"${b.city}"`,
          `"${b.region}"`,
          String(b.employees_count),
          String(b.kpi_score),
          String(b.attendance_rate ?? '-'),
          String(b.overtime_hours ?? 0),
        ];
        if (hasPermission('finance.payroll.view')) cols.push(String(b.operating_cost_idr ?? 0));
        return cols.join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ringkasan-eksekutif-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  const growthSeries = data?.charts?.workforce_growth || [];
  const maxGrowth = Math.max(10, ...growthSeries.map((g) => Math.max(g.permanent, g.shift_contract)));
  const perfSeries = data?.charts?.performance_trend || [];
  const payrollSeries = data?.charts?.payroll_trend?.series || [];
  const maxPayroll = Math.max(
    1,
    ...payrollSeries.map((p) => p.base_salary + p.allowances + p.overtime_pay)
  );
  const att = data?.charts?.attendance_breakdown;
  const attTotal = Math.max(1, att?.total_events ?? 0);
  const onTimePct = att ? ((att.on_time / attTotal) * 100).toFixed(1) : '0.0';
  const leavePct = att ? ((att.leave / attTotal) * 100).toFixed(1) : '0.0';
  const latePct = att ? ((att.late / attTotal) * 100).toFixed(1) : '0.0';
  const absentPct = att ? ((att.absent / attTotal) * 100).toFixed(1) : '0.0';
  const circumference = 2 * Math.PI * 60;
  const onTimeArc = (Number(onTimePct) / 100) * circumference;
  const lateArc = (Number(latePct) / 100) * circumference;
  const leaveArc = (Number(leavePct) / 100) * circumference;

  const health = data?.health_indicators;
  const canViewPayroll = hasPermission('finance.payroll.view');

  return (
    <div className="space-y-6">
      {/* Executive Page Header */}
      <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-headline text-2xl font-bold text-light-on-surface">Ringkasan Eksekutif</h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-cyan-container text-light-on-cyan-container text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-light-cyan" />
              Data Sinkron · {data ? new Date(data.metadata.refreshed_at).toLocaleTimeString('id-ID') : '...'}
            </span>
          </div>
          <p className="text-sm text-light-on-surface-variant">
            {user?.name || 'Pengguna'} · {allTenantsMode ? `Semua PT (${tenants.length} PT)` : activeTenant?.name || 'Workforce 360'} · {data?.period?.label || 'Periode Berjalan'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Rentang waktu laporan"
            value={period}
            onChange={(e) => setPeriod(e.target.value as any)}
            className="px-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-xs font-semibold text-light-on-surface"
          >
            <option value="2026-12">1 – 31 Des 2026 (Periode Berjalan)</option>
            <option value="2026-11">November 2026 (Bulan Lalu)</option>
            <option value="Q4_2026">Kuartal 4 2026 (Okt – Des)</option>
            <option value="YTD_2026">Tahun Berjalan 2026 (YTD)</option>
          </select>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-white text-xs font-semibold hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            Ekspor Laporan
          </button>

          {canViewPayroll && (
            <Link
              to="/proses-penggajian"
              className="px-3.5 py-2 rounded border border-light-outline-variant bg-white text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low"
            >
              Lihat Payroll
            </Link>
          )}
        </div>
      </section>

      {error && <div className="p-3 rounded bg-light-error-container text-light-error text-sm">{error}</div>}

      <DataLoadFrame
        loading={loading}
        hasData={Boolean(data)}
        loadingLabel="Memuat ringkasan eksekutif..."
        refreshLabel="Memperbarui data periode..."
      >
        <div className="space-y-6">
          {/* 6 KPI Metrics Grid + Sparklines */}
          <section aria-label="Indikator Kinerja Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant">Total Karyawan</span>
            <span className="material-symbols-outlined text-[18px] text-light-cyan">groups</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-light-on-surface">{data?.kpis.total_employees ?? '-'}</div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-light-on-surface-variant">Dalam scope akses</span>
            <svg className="w-16 h-6 text-light-cyan" viewBox="0 0 64 24" fill="none">
              <polyline points={buildPolyline(growthSeries.map((g) => g.permanent + g.shift_contract))} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant">Karyawan Aktif</span>
            <span className="material-symbols-outlined text-[18px] text-light-secondary">person_check</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-light-on-surface">{data?.kpis.active_employees ?? '-'}</div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-light-on-surface-variant tabular-nums">{data?.kpis.active_ratio_pct ?? 0}% rasio aktif</span>
            <svg className="w-16 h-6 text-light-secondary" viewBox="0 0 64 24" fill="none">
              <polyline points={buildPolyline(growthSeries.map((g) => g.permanent))} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant">Tingkat Kehadiran</span>
            <span className="material-symbols-outlined text-[18px] text-light-cyan">fact_check</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-light-on-surface">{data ? `${data.kpis.attendance_rate}%` : '-'}</div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-light-on-surface-variant">Target: 95,0%</span>
            <span className="px-2 py-0.5 rounded-full bg-light-success-container text-light-on-success-container text-[10px] font-semibold">
              {data && data.kpis.attendance_rate >= 95 ? 'Tercapai' : 'Pantau'}
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant">Biaya Penggajian</span>
            <span className="material-symbols-outlined text-[18px] text-light-warning">payments</span>
          </div>
          <div className="text-xl font-bold tabular-nums text-light-on-surface">
            {!data ? '-' : data.kpis.latest_payroll_gross === null ? 'Terbatas RBAC' : formatCompactIdr(data.kpis.latest_payroll_gross)}
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-light-on-surface-variant">
              {data?.kpis.latest_payroll_status === 'restricted' ? 'Butuh izin payroll' : `Status: ${data?.kpis.latest_payroll_status ?? '-'}`}
            </span>
            {canViewPayroll && (
              <svg className="w-16 h-6 text-light-warning" viewBox="0 0 64 24" fill="none">
                <polyline points={buildPolyline(payrollSeries.map((p) => p.base_salary + p.allowances + p.overtime_pay))} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant">Kinerja Organisasi</span>
            <span className="material-symbols-outlined text-[18px] text-light-cyan">speed</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-light-on-surface">{data?.kpis.avg_branch_kpi ?? '-'}</div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-light-on-surface-variant">Skala indeks 0–100</span>
            <svg className="w-16 h-6 text-light-cyan" viewBox="0 0 64 24" fill="none">
              <polyline points={buildPolyline(perfSeries.map((p) => p.actual))} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant">Cabang Aktif</span>
            <span className="material-symbols-outlined text-[18px] text-light-primary">apartment</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-light-on-surface">{data?.kpis.branch_count ?? '-'}</div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-light-on-surface-variant">{data?.kpis.regions_count ?? 0} wilayah aktif</span>
            <span className="text-[11px] font-semibold text-light-primary">{activeTenant?.industry}</span>
          </div>
        </article>
      </section>

      {/* Secondary Operational Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Total Penjualan Retail (Periode)" value={data?.kpis.total_retail_sales_idr != null ? formatIdr(data.kpis.total_retail_sales_idr) : '-'} tone="cyan" hint="Agregat daily_sales dalam scope" />
        <KpiCard label="Lembur Disetujui" value={data?.kpis.approved_overtime_hours != null ? `${data.kpis.approved_overtime_hours} jam` : '-'} tone="warning" hint={`Total absensi lembur: ${data?.kpis.total_overtime_hours ?? 0} jam`} />
        <KpiCard label="Rata-Rata Pencapaian KPI" value={data?.kpis.avg_performance_score != null ? `${data.kpis.avg_performance_score}%` : '-'} tone="success" hint="Evaluasi kinerja karyawan" />
      </div>

      {/* Main Analytics Charts (2x2 Grid) */}
      <section aria-label="Analitik Utama Organisasi" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Workforce Growth */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col gap-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-light-on-surface">Tren Pertumbuhan Tenaga Kerja</h2>
              <p className="text-xs text-light-on-surface-variant">Perbandingan karyawan tetap vs shift/kontrak (Jul – Des 2026)</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-light-primary" />Tetap</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-light-cyan" />Shift &amp; Kontrak</span>
            </div>
          </header>
          <svg viewBox="0 0 560 190" className="w-full h-48">
            {[20, 60, 100, 140].map((y) => (
              <line key={y} x1="44" y1={y} x2="544" y2={y} stroke="#E0E2EA" strokeDasharray="3 3" />
            ))}
            {[0, 0.33, 0.66, 1].map((frac, idx) => (
              <text key={idx} x="8" y={144 - idx * 40} fill="#43474D" fontSize="11">
                {Math.round(maxGrowth * frac)}
              </text>
            ))}
            {growthSeries.length > 0 && (
              <>
                <polyline
                  points={growthSeries
                    .map((g, i) => `${56 + i * 95},${(145 - (g.permanent / maxGrowth) * 120).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#001428"
                  strokeWidth="2.5"
                />
                <polyline
                  points={growthSeries
                    .map((g, i) => `${56 + i * 95},${(145 - (g.shift_contract / maxGrowth) * 120).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#006780"
                  strokeWidth="2.5"
                />
                {growthSeries.map((g, i) => {
                  const x = 56 + i * 95;
                  const y1 = 145 - (g.permanent / maxGrowth) * 120;
                  const y2 = 145 - (g.shift_contract / maxGrowth) * 120;
                  return (
                    <g key={g.month}>
                      <circle cx={x} cy={y1} r="3.5" fill="#001428" />
                      <circle cx={x} cy={y2} r="3.5" fill="#006780" />
                      <text x={x} y="176" textAnchor="middle" fill="#43474D" fontSize="11">{g.month}</text>
                    </g>
                  );
                })}
              </>
            )}
          </svg>
        </article>

        {/* Chart 2: Organizational Performance Trend */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col gap-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-light-on-surface">Tren Kinerja Organisasi</h2>
              <p className="text-xs text-light-on-surface-variant">Indeks produktivitas &amp; KPI terhadap target minimal 85,0</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-light-cyan" />Aktual</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed border-light-secondary" />Target (85)</span>
            </div>
          </header>
          <svg viewBox="0 0 560 190" className="w-full h-48">
            {[20, 60, 100, 140].map((y, idx) => (
              <g key={y}>
                <line x1="44" y1={y} x2="544" y2={y} stroke="#E0E2EA" strokeDasharray="3 3" />
                <text x="14" y={y + 4} fill="#43474D" fontSize="11">{100 - idx * 10}</text>
              </g>
            ))}
            <line x1="44" y1="80" x2="544" y2="80" stroke="#1D4ED8" strokeWidth="1.5" strokeDasharray="5 4" />
            {perfSeries.length > 0 && (
              <>
                <polyline
                  points={perfSeries
                    .map((p, i) => `${56 + i * 95},${Math.max(15, Math.min(150, 140 - (p.actual - 70) * 4)).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#006780"
                  strokeWidth="2.5"
                />
                {perfSeries.map((p, i) => {
                  const x = 56 + i * 95;
                  const y = Math.max(15, Math.min(150, 140 - (p.actual - 70) * 4));
                  return (
                    <g key={p.month}>
                      <circle cx={x} cy={y} r="3.5" fill="#006780" />
                      <text x={x} y={y - 8} textAnchor="middle" fill="#006780" fontSize="10" fontWeight="600">{p.actual}</text>
                      <text x={x} y="176" textAnchor="middle" fill="#43474D" fontSize="11">{p.month}</text>
                    </g>
                  );
                })}
              </>
            )}
          </svg>
        </article>

        {/* Chart 3: Payroll Cost Trend (RBAC guarded) */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col gap-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-light-on-surface">Tren Biaya Penggajian</h2>
              <p className="text-xs text-light-on-surface-variant">Komposisi gaji pokok, tunjangan, dan lembur 6 bulan terakhir</p>
            </div>
            {!data?.charts?.payroll_trend?.restricted && (
              <div className="flex items-center gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-light-primary" />Pokok</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-light-secondary" />Tunjangan</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-light-cyan" />Lembur</span>
              </div>
            )}
          </header>
          {data?.charts?.payroll_trend?.restricted ? (
            <div className="h-48 rounded-lg bg-light-surface-container-low border border-dashed border-light-outline-variant flex flex-col items-center justify-center p-6 text-center">
              <span className="material-symbols-outlined text-2xl text-light-on-surface-variant mb-2">lock</span>
              <div className="text-sm font-semibold text-light-on-surface">Grafik Biaya Penggajian Terbatas RBAC</div>
              <p className="text-xs text-light-on-surface-variant mt-1">Hanya role Finance atau Superadmin dengan izin `finance.payroll.view` yang dapat melihat rincian biaya gaji.</p>
            </div>
          ) : (
            <svg viewBox="0 0 560 190" className="w-full h-48">
              {[20, 60, 100, 140].map((y) => (
                <line key={y} x1="44" y1={y} x2="544" y2={y} stroke="#E0E2EA" strokeDasharray="3 3" />
              ))}
              {payrollSeries.map((p, i) => {
                const x = 52 + i * 90;
                const scale = 130 / maxPayroll;
                const hBase = Math.max(2, p.base_salary * scale);
                const hAllow = Math.max(1, p.allowances * scale);
                const hOt = Math.max(1, p.overtime_pay * scale);
                const yBase = 155 - hBase;
                const yAllow = yBase - hAllow;
                const yOt = yAllow - hOt;
                return (
                  <g key={p.month}>
                    <rect x={x} y={yBase} width="32" height={hBase} rx="2" fill="#001428" />
                    <rect x={x} y={yAllow} width="32" height={hAllow} rx="2" fill="#1D4ED8" />
                    <rect x={x} y={yOt} width="32" height={hOt} rx="2" fill="#006780" />
                    <text x={x + 16} y="176" textAnchor="middle" fill="#43474D" fontSize="11">{p.month}</text>
                  </g>
                );
              })}
            </svg>
          )}
        </article>

        {/* Chart 4: Attendance Breakdown Donut */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-light-on-surface">Ringkasan Kehadiran</h2>
              <p className="text-xs text-light-on-surface-variant">Distribusi {att?.total_events?.toLocaleString('id-ID') ?? 0} log presensi pada periode terpilih</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-light-success-container text-light-on-success-container text-xs font-semibold tabular-nums">
              {att?.rate_pct ?? 0}% Hadir
            </span>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-6">
            <div className="sm:col-span-5 flex justify-center">
              <svg viewBox="0 0 160 160" className="w-36 h-36">
                <circle cx="80" cy="80" r="60" fill="none" stroke="#E0E2EA" strokeWidth="18" />
                <circle cx="80" cy="80" r="60" fill="none" stroke="#006780" strokeWidth="18" strokeDasharray={`${onTimeArc} ${circumference}`} strokeDashoffset="0" transform="rotate(-90 80 80)" />
                <circle cx="80" cy="80" r="60" fill="none" stroke="#1D4ED8" strokeWidth="18" strokeDasharray={`${lateArc} ${circumference}`} strokeDashoffset={-onTimeArc} transform="rotate(-90 80 80)" />
                <circle cx="80" cy="80" r="60" fill="none" stroke="#9B4500" strokeWidth="18" strokeDasharray={`${leaveArc} ${circumference}`} strokeDashoffset={-(onTimeArc + lateArc)} transform="rotate(-90 80 80)" />
                <text x="80" y="76" textAnchor="middle" fill="#0B1C30" fontSize="20" fontWeight="700">{att?.rate_pct ?? 0}%</text>
                <text x="80" y="95" textAnchor="middle" fill="#43474D" fontSize="11">Kehadiran</text>
              </svg>
            </div>
            <div className="sm:col-span-7 space-y-3 text-xs">
              {[
                { label: 'Hadir Tepat Waktu / Lembur', pct: onTimePct, count: att?.on_time ?? 0, color: 'bg-light-cyan' },
                { label: 'Cuti & Izin Resmi', pct: leavePct, count: att?.leave ?? 0, color: 'bg-light-warning' },
                { label: 'Terlambat', pct: latePct, count: att?.late ?? 0, color: 'bg-light-secondary' },
                { label: 'Tanpa Keterangan (Absent)', pct: absentPct, count: att?.absent ?? 0, color: 'bg-light-error' },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span>{row.label}</span>
                    <span className="tabular-nums">{row.pct}% ({row.count.toLocaleString('id-ID')})</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-variant overflow-hidden">
                    <div className={`h-full ${row.color} rounded-full`} style={{ width: `${Math.min(100, Math.max(2, Number(row.pct)))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>

      {/* Organizational Health Indicators */}
      <section aria-label="Indikator Kesehatan Organisasi" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-light-primary">health_and_safety</span>
            <h2 className="text-lg font-semibold text-light-on-surface">Indikator Kesehatan Organisasi</h2>
          </div>
          <span className="text-xs text-light-on-surface-variant">Stabilitas SDM, rasio lembur, kepatuhan K3, dan cakupan shift</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 space-y-3">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-light-on-surface-variant">Retensi Karyawan</span>
              <span className="px-2 py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-semibold">Sehat</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-xl font-bold tabular-nums">{health?.retention_pct ?? '-'}%</span>
              <span className="text-xs text-light-on-surface-variant tabular-nums">Turnover {health?.turnover_pct ?? 0}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-variant overflow-hidden">
              <div className="h-full bg-light-cyan rounded-full" style={{ width: `${health?.retention_pct ?? 0}%` }} />
            </div>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 space-y-3">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-light-on-surface-variant">Rasio Jam Lembur</span>
              <span className={`px-2 py-0.5 rounded-full font-semibold ${(health?.overtime_ratio_pct ?? 0) > 10 ? 'bg-light-warning-container text-light-on-warning-container' : 'bg-light-success-container text-light-on-success-container'}`}>
                {(health?.overtime_ratio_pct ?? 0) > 10 ? 'Waspada' : 'Normal'}
              </span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-xl font-bold tabular-nums">{health?.overtime_ratio_pct ?? '-'}%</span>
              <span className="text-xs text-light-on-surface-variant">Batas: 10,0%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-variant overflow-hidden">
              <div className="h-full bg-light-warning rounded-full" style={{ width: `${Math.min(100, (health?.overtime_ratio_pct ?? 0) * 6)}%` }} />
            </div>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 space-y-3">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-light-on-surface-variant">Kepatuhan K3 &amp; Sertifikasi</span>
              <span className="px-2 py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-semibold">Optimal</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-xl font-bold tabular-nums">{health?.training_compliance_pct ?? '-'}%</span>
              <span className="text-xs text-light-on-surface-variant">Program pelatihan aktif</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-variant overflow-hidden">
              <div className="h-full bg-light-cyan rounded-full" style={{ width: `${health?.training_compliance_pct ?? 0}%` }} />
            </div>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 space-y-3">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-light-on-surface-variant">Kesiapan Cakupan Shift</span>
              <span className="px-2 py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-semibold">Optimal</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-xl font-bold tabular-nums">{health?.shift_coverage_pct ?? '-'}%</span>
              <span className="text-xs text-light-on-surface-variant">Jadwal 14 hari terbit</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-variant overflow-hidden">
              <div className="h-full bg-light-secondary rounded-full" style={{ width: `${health?.shift_coverage_pct ?? 0}%` }} />
            </div>
          </article>
        </div>
      </section>

      {/* ML Intelligence Insights (Superadmin Only per RBAC) */}
      {!data?.insights?.restricted && (data?.insights?.items?.length ?? 0) > 0 && (
        <section aria-label="Wawasan Intelijen Organisasi" className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-cyan">psychology</span>
              <h2 className="text-lg font-semibold text-light-on-surface">Wawasan Intelijen &amp; Peringatan Dini (ML)</h2>
            </div>
            <span className="text-xs text-light-on-surface-variant">Khusus Superadmin · Dihitung dari cabang, absensi, lembur &amp; warehouse</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {data!.insights!.items.map((ins, i) => (
              <article key={i} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        ins.tone === 'error'
                          ? 'bg-light-error-container text-light-on-error-container'
                          : ins.tone === 'warning'
                            ? 'bg-light-warning-container text-light-on-warning-container'
                            : 'bg-light-cyan-container text-light-on-cyan-container'
                      }`}
                    >
                      {ins.badge}
                    </span>
                    <span className="text-[11px] text-light-on-surface-variant">{ins.period}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-light-on-surface">{ins.title}</h3>
                  <p className="text-xs text-light-on-surface-variant">{ins.summary}</p>
                </div>
                <footer className="pt-3 border-t border-light-outline-variant flex items-center justify-between text-xs">
                  <span className="font-mono text-light-on-surface-variant">Keyakinan {ins.confidence}</span>
                  {ins.link ? (
                    <Link to={ins.link} className="font-semibold text-light-secondary hover:underline">
                      {ins.action_label} →
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedDrawer({ title: ins.title, subtitle: ins.badge, desc: ins.detail, branchId: ins.branch_id })}
                      className="font-semibold text-light-secondary hover:underline"
                    >
                      {ins.action_label} →
                    </button>
                  )}
                </footer>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Branch Performance Comparison Table */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-light-on-surface">Perbandingan Kinerja Cabang</h2>
            <p className="text-xs text-light-on-surface-variant">Menampilkan {branches.length} dari {data?.branches.length ?? 0} cabang dalam scope Anda</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${filterTab === 'all' ? 'bg-light-primary text-white' : 'bg-light-surface-container-low text-light-on-surface'}`}
            >
              Semua ({data?.branches.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('attention')}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${filterTab === 'attention' ? 'bg-light-warning text-white' : 'bg-light-surface-container-low text-light-on-surface'}`}
            >
              Perlu Perhatian (&lt; 85)
            </button>
            <input
              id="exec-branch-search"
              type="text"
              placeholder="Filter cabang atau wilayah..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-1.5 rounded border border-light-outline-variant text-sm w-full sm:w-56"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Kehadiran</th>
                <th className="px-4 py-3">Skor KPI</th>
                {canViewPayroll && <th className="px-4 py-3">Beban Gaji+Lembur</th>}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {branches.map((b) => {
                const score = parseFloat(b.kpi_score);
                return (
                  <tr key={b.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                    <td className="px-4 py-3 font-medium">{b.name}</td>
                    <td className="px-4 py-3 text-light-on-surface-variant text-xs">{b.city} · {b.region}</td>
                    <td className="px-4 py-3 tabular-nums">{b.employees_count}</td>
                    <td className="px-4 py-3 tabular-nums">{b.attendance_rate ?? '-'}%</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{b.kpi_score}</td>
                    {canViewPayroll && <td className="px-4 py-3 font-mono text-xs tabular-nums">{formatCompactIdr(b.operating_cost_idr)}</td>}
                    <td className="px-4 py-3">
                      <StatusBadge status={score >= 85 ? 'active' : 'warning'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDrawer({
                            title: b.name,
                            subtitle: `${b.code} · ${b.city} (${b.region})`,
                            desc: `Skor KPI ${b.kpi_score} dengan ${b.employees_count} SDM aktif, kehadiran ${b.attendance_rate ?? 0}%, dan total lembur ${b.overtime_hours ?? 0} jam.`,
                            branchId: b.id,
                          })
                        }
                        className="text-xs font-semibold text-light-secondary hover:underline"
                      >
                        Analisis Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      </DataLoadFrame>

      {/* Detail SlideDrawer */}
      <SlideDrawer
        open={Boolean(selectedDrawer)}
        title={selectedDrawer?.title || ''}
        subtitle={selectedDrawer?.subtitle || 'Ringkasan Intelijen Cabang'}
        onClose={() => setSelectedDrawer(null)}
        footer={
          <>
            <button type="button" onClick={() => setSelectedDrawer(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Tutup
            </button>
            <Link
              to={selectedDrawer?.branchId ? `/akar-masalah-cabang?branch=${selectedDrawer.branchId}` : '/akar-masalah-cabang'}
              onClick={() => setSelectedDrawer(null)}
              className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold"
            >
              Buka Akar Masalah
            </Link>
          </>
        }
      >
        {selectedDrawer && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
              <div className="text-xs text-light-on-surface-variant">{selectedDrawer.subtitle}</div>
              <p className="text-sm text-light-on-surface mt-2">{selectedDrawer.desc}</p>
            </div>
          </div>
        )}
      </SlideDrawer>

      {/* Export Report Modal */}
      {exportOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setExportOpen(false)}>
          <div className="w-full max-w-md bg-white border border-light-outline-variant rounded-lg p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-base font-semibold">Ekspor Laporan Eksekutif</h3>
                <p className="text-xs text-light-on-surface-variant mt-1">Periode: {data?.period?.label}</p>
              </div>
              <button type="button" onClick={() => setExportOpen(false)} className="text-xs px-2 py-1 border rounded">✕</button>
            </div>
            <div className="space-y-2 text-sm">
              <label className="flex items-center justify-between p-3 border rounded cursor-pointer">
                <span>Data Kinerja Cabang Ter-scope (CSV)</span>
                <input type="radio" name="export_fmt" checked={exportFormat === 'csv'} onChange={() => setExportFormat('csv')} />
              </label>
              <label className="flex items-center justify-between p-3 border rounded cursor-pointer">
                <span>Cetak / Simpan Ringkasan Eksekutif (PDF)</span>
                <input type="radio" name="export_fmt" checked={exportFormat === 'pdf'} onChange={() => setExportFormat('pdf')} />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExportOpen(false)} className="px-4 py-2 rounded border text-xs font-semibold">Batal</button>
              <button type="button" onClick={handleExport} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">Unduh Laporan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
