import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr } from '../lib/api';

interface BranchSummary {
  id: number;
  code: string;
  name: string;
  city: string;
  region: string;
  kpi_score: string;
  employees_count: number;
}

interface ExecutiveData {
  kpis: {
    total_employees: number;
    active_employees: number;
    attendance_rate: number;
    total_overtime_hours: number;
    latest_payroll_gross: string;
    latest_payroll_status: string;
    branch_count: number;
    total_retail_sales_idr?: number;
    approved_overtime_hours?: number;
    avg_performance_score?: number;
  };
  branches: BranchSummary[];
  metadata: { source: string; refreshed_at: string; note: string };
}

export function ExecutiveSummaryPage() {
  const { activeTenant, hasPermission } = useAuth();
  const [data, setData] = useState<ExecutiveData | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'attention'>('all');
  const [search, setSearch] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<BranchSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ExecutiveData>('/analytics/executive')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, [activeTenant?.id]);

  const branches = (data?.branches || []).filter((b) => {
    if (filterTab === 'attention' && parseFloat(b.kpi_score) >= 85) return false;
    if (search && !`${b.name} ${b.city} ${b.code}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      <PageHeader
        title="Ringkasan Eksekutif"
        subtitle={data ? `${data.metadata.note} (Sumber: ${data.metadata.source})` : 'Memuat ringkasan organisasi...'}
        actions={
          hasPermission('finance.payroll.view') && (
            <Link
              to="/proses-penggajian"
              className="px-3.5 py-2 rounded bg-light-primary text-white text-xs font-semibold hover:bg-light-primary-container"
            >
              Lihat Payroll
            </Link>
          )
        }
      />

      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KpiCard
          label="Karyawan Dalam Scope"
          value={data?.kpis.total_employees ?? '-'}
          hint={`${data?.kpis.active_employees ?? 0} aktif`}
        />
        <KpiCard
          label="Tingkat Kehadiran"
          value={data ? `${data.kpis.attendance_rate}%` : '-'}
          tone="success"
          hint={`Total lembur: ${data?.kpis.total_overtime_hours ?? 0} jam`}
        />
        <KpiCard
          label="Payroll Bruto Terakhir"
          value={
            !data
              ? '-'
              : data.kpis.latest_payroll_gross === null
                ? 'Terbatas RBAC'
                : formatIdr(data.kpis.latest_payroll_gross)
          }
          tone="cyan"
          hint={
            data?.kpis.latest_payroll_status === 'restricted'
              ? 'Memerlukan izin finance.payroll.view'
              : `Status: ${data?.kpis.latest_payroll_status ?? '-'}`
          }
        />
        <KpiCard
          label="Cabang Aktif"
          value={data?.kpis.branch_count ?? '-'}
          hint={activeTenant?.industry}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <KpiCard
          label="Total Penjualan Retail 2026"
          value={data?.kpis.total_retail_sales_idr != null ? formatIdr(data.kpis.total_retail_sales_idr) : '-'}
          tone="cyan"
          hint="Agregat transaksi penjualan harian dalam scope"
        />
        <KpiCard
          label="Lembur Disetujui"
          value={data?.kpis.approved_overtime_hours != null ? `${data.kpis.approved_overtime_hours} jam` : '-'}
          tone="warning"
          hint="Catatan overtime_records berstatus approved"
        />
        <KpiCard
          label="Rata-Rata Pencapaian KPI"
          value={data?.kpis.avg_performance_score != null ? `${data.kpis.avg_performance_score}%` : '-'}
          tone="success"
          hint="Evaluasi kinerja bulanan karyawan"
        />
      </div>

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${
                filterTab === 'all' ? 'bg-light-primary text-white' : 'bg-light-surface-container-low text-light-on-surface'
              }`}
            >
              Semua Cabang ({data?.branches.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('attention')}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${
                filterTab === 'attention' ? 'bg-light-warning text-white' : 'bg-light-surface-container-low text-light-on-surface'
              }`}
            >
              Perlu Perhatian (&lt; 85)
            </button>
          </div>
          <input
            id="exec-branch-search"
            name="branch_search"
            type="text"
            placeholder="Filter cabang atau kota..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-1.5 rounded border border-light-outline-variant text-sm w-full sm:w-64"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Skor KPI</th>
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
                    <td className="px-4 py-3 text-light-on-surface-variant">{b.city} · {b.region}</td>
                    <td className="px-4 py-3 tabular-nums">{b.employees_count}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{b.kpi_score}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={score >= 85 ? 'active' : 'warning'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedBranch(b)}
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

      <SlideDrawer
        open={Boolean(selectedBranch)}
        title={selectedBranch?.name || ''}
        subtitle="Ringkasan Intelijen Cabang"
        onClose={() => setSelectedBranch(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setSelectedBranch(null)}
              className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold"
            >
              Tutup
            </button>
            <Link
              to="/akar-masalah-cabang"
              onClick={() => setSelectedBranch(null)}
              className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold"
            >
              Buka Akar Masalah
            </Link>
          </>
        }
      >
        {selectedBranch && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
              <div className="text-xs text-light-on-surface-variant">Kode & Wilayah</div>
              <div className="text-sm font-semibold mt-1">{selectedBranch.code} · {selectedBranch.city} ({selectedBranch.region})</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <KpiCard label="Skor KPI" value={selectedBranch.kpi_score} tone={parseFloat(selectedBranch.kpi_score) >= 85 ? 'success' : 'warning'} />
              <KpiCard label="Karyawan" value={selectedBranch.employees_count} />
            </div>
            <p className="text-xs text-light-on-surface-variant">
              Drawer ini tetap responsif pada viewport apa pun sehingga tombol footer selalu dapat dijangkau.
            </p>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
