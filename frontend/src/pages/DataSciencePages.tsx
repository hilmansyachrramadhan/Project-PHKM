import { useEffect, useMemo, useState } from 'react';
import { CLUSTER_PALETTE, ClusterScatterSvg, ForecastSvgChart, MetadataBanner } from '../components/AnalyticsCharts';
import { DataLoadFrame, KpiCard, PageHeader, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr, useApiQuery } from '../lib/api';

function useRegions(scopeKey?: string | number) {
  const [regions, setRegions] = useState<string[]>([]);
  useEffect(() => {
    apiRequest<{ branches: { region: string }[] }>('/organization/units')
      .then((r) => setRegions(Array.from(new Set(r.data.branches.map((b) => b.region).filter(Boolean))).sort()))
      .catch(() => {});
  }, [scopeKey]);
  return regions;
}

// 1. Deteksi Anomali Operasional (#3)
export function AnomalyDetectionPage() {
  const { scopeKey } = useAuth();
  const [severityFilter, setSeverityFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const { data, loading, error } = useApiQuery('/intelligence/anomalies', scopeKey);

  const branchOptions = useMemo(
    () => Array.from(new Set<string>((data?.anomalies || []).map((a: any) => String(a.location)))),
    [data]
  );

  const filteredAnomalies = useMemo(
    () =>
      (data?.anomalies || []).filter(
        (a: any) =>
          (!severityFilter || a.severity === severityFilter) &&
          (!branchFilter || a.location === branchFilter)
      ),
    [data, severityFilter, branchFilter]
  );

  return (
    <div>
      <PageHeader
        title="Deteksi Anomali Kehadiran, Lembur & Biaya"
        subtitle="Model IsolationForest + Robust Z-Score (hanya sinyal investigasi, bukan tuduhan pelanggaran)."
        actions={
          <div className="flex flex-wrap gap-2">
            <select id="anomaly-severity-filter" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Keparahan</option>
              <option value="Kritis">Kritis</option>
              <option value="Sedang">Sedang</option>
            </select>
            <select id="anomaly-branch-filter" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Cabang ({branchOptions.length})</option>
              {branchOptions.map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat analisis anomali..." refreshLabel="Memperbarui deteksi anomali...">
      {data && (
        <>
          <div className="grid sm:grid-cols-3 gap-4 mb-6">
            <KpiCard label="Anomali Kritis" value={data.summary.critical} tone="error" />
            <KpiCard label="Peringatan Sedang" value={data.summary.moderate} tone="warning" />
            <KpiCard label="Presisi Model" value={`${data.summary.precision_pct}%`} tone="success" />
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Jenis Anomali & Lokasi</th><th className="px-4 py-3">Deviasi (Z-Score)</th><th className="px-4 py-3">Penjelasan Model</th><th className="px-4 py-3">Keparahan</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredAnomalies.map((a: any, i: number) => (
                  <tr key={i}>
                    <td className="px-4 py-3 font-medium">{a.location}<div className="text-xs text-light-on-surface-variant">{a.type}</div></td>
                    <td className="px-4 py-3 font-mono font-semibold">{a.z_score} SD</td>
                    <td className="px-4 py-3 text-xs">{a.explanation}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.severity} /></td>
                  </tr>
                ))}
                {filteredAnomalies.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-xs">Tidak ada anomali pada filter saat ini.</td></tr>}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={data.metadata} />
        </>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 2. Prediksi Turnover Karyawan (#19)
export function TurnoverRiskPage() {
  const { scopeKey } = useAuth();
  const [horizon, setHorizon] = useState('90');
  const [bandFilter, setBandFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const { data, loading, error } = useApiQuery(`/intelligence/turnover-risk?horizon_days=${horizon}`, scopeKey);

  const branchOptions = useMemo(
    () => Array.from(new Set<string>((data?.risk_rows || []).map((r: any) => String(r.branch_name)))).sort(),
    [data]
  );

  const filteredRows = useMemo(
    () =>
      (data?.risk_rows || []).filter(
        (r: any) =>
          (!bandFilter || r.risk_band === bandFilter) &&
          (!branchFilter || r.branch_name === branchFilter)
      ),
    [data, bandFilter, branchFilter]
  );

  return (
    <div>
      <PageHeader
        title="Prediksi Risiko Turnover Karyawan"
        subtitle="Analisis faktor organisasi terkait atrisi (dilarang untuk pemecatan atau sanksi otomatis)."
        actions={
          <div className="flex flex-wrap gap-2">
            <select id="turnover-horizon" value={horizon} onChange={(e) => setHorizon(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="30">Horizon: 30 Hari</option>
              <option value="90">Horizon: 90 Hari</option>
            </select>
            <select id="turnover-band-filter" value={bandFilter} onChange={(e) => setBandFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Pita Risiko</option>
              <option value="Tinggi">Tinggi</option>
              <option value="Sedang">Sedang</option>
              <option value="Rendah">Rendah</option>
            </select>
            <select id="turnover-branch-filter" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Cabang ({branchOptions.length})</option>
              {branchOptions.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat analisis risiko turnover..." refreshLabel={`Menghitung proyeksi ${horizon} hari...`}>
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <KpiCard label="Proyeksi Turnover" value={`${data.summary.projected_turnover_pct}%`} tone="warning" />
            <KpiCard label="SDM Perlu Perhatian" value={`${data.summary.at_risk_headcount} SDM`} tone="cyan" />
            <KpiCard label="ROC-AUC Model" value={data.summary.auc_roc} tone="success" />
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
            <h2 className="text-sm font-semibold mb-3">Kepentingan Fitur (Faktor Penentu)</h2>
            <div className="space-y-3">
              {data.shap_drivers.map((d: any) => (
                <div key={d.feature}>
                  <div className="flex justify-between text-xs mb-1"><span>{d.feature}</span><span className="font-mono font-semibold">{Math.round(d.weight * 100)}%</span></div>
                  <div className="h-2 rounded-full bg-light-surface-container-low overflow-hidden"><div className="h-full bg-light-secondary" style={{ width: `${d.weight * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Karyawan & Cabang</th><th className="px-4 py-3">Skor Risiko</th><th className="px-4 py-3">Pemicu Utama</th><th className="px-4 py-3">Pita Risiko</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredRows.slice(0, 60).map((r: any) => (
                  <tr key={r.employee_id}>
                    <td className="px-4 py-3 font-medium">{r.full_name}<div className="text-xs text-light-on-surface-variant">{r.branch_name}</div></td>
                    <td className="px-4 py-3 font-mono">{r.risk_score}</td>
                    <td className="px-4 py-3 text-xs">{r.primary_driver}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.risk_band} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={{ ...data.metadata, limitations: data.ethics_notice }} />
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 3. Peramalan Kebutuhan SDM (#16)
export function WorkforceForecastPage() {
  const { scopeKey } = useAuth();
  const regions = useRegions(scopeKey);
  const [region, setRegion] = useState('');
  const [horizonMonths, setHorizonMonths] = useState('4');
  const qs = new URLSearchParams({ horizon_months: horizonMonths });
  if (region) qs.set('region', region);
  const { data, loading, error } = useApiQuery(`/intelligence/workforce-forecast?${qs.toString()}`, scopeKey);

  return (
    <div>
      <PageHeader
        title="Peramalan Kebutuhan SDM"
        subtitle="Proyeksi kebutuhan staffing berbasis Ridge Time-Series & interval keyakinan 95%."
        actions={
          <div className="flex flex-wrap gap-2">
            <select id="wf-horizon-filter" value={horizonMonths} onChange={(e) => setHorizonMonths(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="2">Horizon: 2 Bulan</option>
              <option value="4">Horizon: 4 Bulan</option>
              <option value="6">Horizon: 6 Bulan</option>
            </select>
            <select id="wf-region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Wilayah ({regions.length})</option>
              {regions.map((rg) => (
                <option key={rg} value={rg}>{rg}</option>
              ))}
            </select>
          </div>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat proyeksi kebutuhan SDM..." refreshLabel="Menghitung ulang proyeksi SDM...">
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <KpiCard label="Staffing Saat Ini" value={data.summary.current_staffing} hint={data.summary.region_filter} />
            <KpiCard label="Proyeksi Puncak" value={data.summary.projected_peak} tone="cyan" />
            <KpiCard label="Estimasi Kesenjangan" value={`+${data.summary.estimated_gap} SDM`} tone="warning" />
          </div>
          <ForecastSvgChart title="Historis vs Proyeksi Kebutuhan Tenaga Kerja" series={data.series} unit=" SDM" />
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-2">
            <h2 className="text-sm font-semibold">Penggerak Permintaan Utama</h2>
            {data.drivers.map((d: any) => (
              <div key={d.name} className="flex justify-between text-xs py-1 border-b last:border-0 border-light-outline-variant">
                <span>{d.name}</span><span className="font-mono font-semibold">{d.impact}%</span>
              </div>
            ))}
          </div>
          <MetadataBanner metadata={data.metadata} />
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 4. Peramalan Biaya Penggajian (#15)
export function PayrollForecastPage() {
  const { scopeKey } = useAuth();
  const regions = useRegions(scopeKey);
  const [region, setRegion] = useState('');
  const [horizonMonths, setHorizonMonths] = useState('4');
  const qs = new URLSearchParams({ horizon_months: horizonMonths });
  if (region) qs.set('region', region);
  const { data, loading, error } = useApiQuery(`/intelligence/payroll-forecast?${qs.toString()}`, scopeKey);

  return (
    <div>
      <PageHeader
        title="Peramalan Biaya Penggajian & Lembur"
        subtitle="Proyeksi beban payroll bulanan (bukan pengganti kalkulasi transaksi payroll Laravel)."
        actions={
          <div className="flex flex-wrap gap-2">
            <select id="pf-horizon-filter" value={horizonMonths} onChange={(e) => setHorizonMonths(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="2">Horizon: 2 Bulan</option>
              <option value="4">Horizon: 4 Bulan</option>
              <option value="6">Horizon: 6 Bulan</option>
            </select>
            <select id="pf-region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Wilayah ({regions.length})</option>
              {regions.map((rg) => (
                <option key={rg} value={rg}>{rg}</option>
              ))}
            </select>
          </div>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat proyeksi biaya payroll..." refreshLabel="Menghitung ulang proyeksi biaya...">
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-4 gap-4">
            <KpiCard label="Baseline Bulanan" value={formatIdr(data.summary.baseline_monthly_idr)} />
            <KpiCard label="Proyeksi Bulan Depan" value={formatIdr(data.summary.projected_next_month_idr)} tone="cyan" />
            <KpiCard label="Perubahan" value={`${data.summary.projected_delta_pct >= 0 ? '+' : ''}${data.summary.projected_delta_pct}%`} tone="warning" />
            <KpiCard label="MAPE Model" value={`${data.summary.mape_pct}%`} tone="success" />
          </div>
          <ForecastSvgChart title="Historis vs Proyeksi Biaya Penggajian (Juta Rp)" series={data.series} unit=" jt" divisor={1_000_000} />
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-2">
            <h2 className="text-sm font-semibold">Faktor Kenaikan Biaya</h2>
            {data.cost_drivers.map((c: any) => (
              <div key={c.factor} className="flex justify-between text-xs py-1 border-b last:border-0 border-light-outline-variant">
                <span>{c.factor}</span><span className="font-mono font-semibold">{c.share_pct}%</span>
              </div>
            ))}
          </div>
          <MetadataBanner metadata={data.metadata} />
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 5. Peramalan Produktivitas (#17)
export function ProductivityForecastPage() {
  const { scopeKey } = useAuth();
  const regions = useRegions(scopeKey);
  const [region, setRegion] = useState('');
  const q = region ? `?region=${encodeURIComponent(region)}` : '';
  const { data, loading, error } = useApiQuery(`/intelligence/productivity-forecast${q}`, scopeKey);

  return (
    <div>
      <PageHeader
        title="Peramalan Indeks Produktivitas Organisasi"
        subtitle="Proyeksi indeks produktivitas mempertimbangkan cakupan shift & beban lembur."
        actions={
          <select id="prod-region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
            <option value="">Semua Wilayah ({regions.length})</option>
            {regions.map((rg) => (
              <option key={rg} value={rg}>{rg}</option>
            ))}
          </select>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat proyeksi produktivitas..." refreshLabel="Menghitung ulang indeks produktivitas...">
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <KpiCard label="Proyeksi Indeks" value={`${data.summary.projected_index} (${data.summary.confidence_band})`} tone="cyan" />
            <KpiCard label="Skor R²" value={data.summary.r2_score} tone="success" />
            <KpiCard label="Horizon" value="3 Bulan" />
          </div>
          <ForecastSvgChart title="Historis vs Proyeksi Indeks Produktivitas" series={data.series} />
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-2">
            <h2 className="text-sm font-semibold">Faktor Penentu Produktivitas</h2>
            {data.drivers.map((d: any) => (
              <div key={d.factor} className="flex justify-between text-xs py-1 border-b last:border-0 border-light-outline-variant">
                <span>{d.factor}</span><span className="font-mono font-semibold">{d.impact_pts}</span>
              </div>
            ))}
          </div>
          <MetadataBanner metadata={data.metadata} />
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 6. Prediksi Kinerja Cabang (#18)
export function BranchPerformancePredPage() {
  const { scopeKey } = useAuth();
  const regions = useRegions(scopeKey);
  const [region, setRegion] = useState('');
  const [outlookFilter, setOutlookFilter] = useState('');
  const [horizonDays, setHorizonDays] = useState('90');
  const qs = new URLSearchParams({ horizon_days: horizonDays });
  if (region) qs.set('region', region);
  const { data, loading, error } = useApiQuery(`/intelligence/branch-performance?${qs.toString()}`, scopeKey);

  const filteredBranches = useMemo(
    () => (data?.branches || []).filter((b: any) => !outlookFilter || b.outlook === outlookFilter),
    [data, outlookFilter]
  );

  return (
    <div>
      <PageHeader
        title="Prediksi Kinerja Cabang & Unit Operasional"
        subtitle={`Aktual vs Prediksi Indeks Kinerja ${horizonDays} Hari ke Depan.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <select id="bp-horizon-filter" value={horizonDays} onChange={(e) => setHorizonDays(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="30">Horizon: 30 Hari</option>
              <option value="90">Horizon: 90 Hari</option>
              <option value="180">Horizon: 180 Hari</option>
            </select>
            <select id="bp-region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Wilayah ({regions.length})</option>
              {regions.map((rg) => (
                <option key={rg} value={rg}>{rg}</option>
              ))}
            </select>
            <select id="bp-outlook-filter" value={outlookFilter} onChange={(e) => setOutlookFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Prospek</option>
              <option value="Positif">Positif</option>
              <option value="Perlu Intervensi">Perlu Intervensi</option>
            </select>
          </div>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat prediksi kinerja cabang..." refreshLabel={`Menghitung prediksi ${horizonDays} hari...`}>
      {data && (
        <>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Cabang</th><th className="px-4 py-3">Aktual</th><th className="px-4 py-3">Prediksi {horizonDays} Hari</th><th className="px-4 py-3">Faktor Penentu</th><th className="px-4 py-3">Prospek</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredBranches.map((b: any) => (
                  <tr key={b.branch_id}>
                    <td className="px-4 py-3 font-medium">{b.branch_name}<div className="text-xs text-light-on-surface-variant">{b.region}</div></td>
                    <td className="px-4 py-3 font-mono">{b.actual_kpi}</td>
                    <td className="px-4 py-3 font-mono font-semibold">{b.predicted_kpi_90d} ({b.delta >= 0 ? `+${b.delta}` : b.delta})</td>
                    <td className="px-4 py-3 text-xs">{b.driver}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.outlook} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={data.metadata} />
        </>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 7. Segmentasi Tenaga Kerja (#24)
export function WorkforceSegmentationPage() {
  const { activeTenant, tenants, allTenantsMode, scopeKey } = useAuth();
  const [clustersCount, setClustersCount] = useState('3');
  const [branchFilter, setBranchFilter] = useState('');
  const [clusterFilter, setClusterFilter] = useState('');
  const effectiveAll = allTenantsMode && tenants.length > 1;
  const qs = new URLSearchParams({ n_clusters: clustersCount });
  if (effectiveAll) {
    qs.set('all_tenants', '1');
  }
  const { data, loading, error } = useApiQuery(`/intelligence/segmentation?${qs.toString()}`, scopeKey);

  useEffect(() => {
    setBranchFilter('');
    setClusterFilter('');
  }, [clustersCount, effectiveAll, scopeKey]);

  const branchOptions = useMemo(
    () => Array.from(new Set<string>((data?.points || []).map((p: any) => String(p.branch_name)))).sort(),
    [data]
  );

  const visiblePoints = useMemo(
    () =>
      (data?.points || []).filter(
        (p: any) =>
          (!branchFilter || p.branch_name === branchFilter) &&
          (!clusterFilter || String(p.cluster_id) === clusterFilter)
      ),
    [data, branchFilter, clusterFilter]
  );

  const insightsSummary = useMemo(() => {
    const pts = visiblePoints as any[];
    if (!pts.length) return null;
    const avgOt = pts.reduce((s, p) => s + Number(p.overtime_hours_month || 0), 0) / pts.length;
    const threshold = Math.max(2, avgOt);
    const healthy = pts.filter((p) => p.kpi_score >= 85 && p.overtime_hours_month < threshold).length;
    const overload = pts.filter((p) => p.overtime_hours_month >= threshold).length;
    const coaching = pts.filter((p) => p.kpi_score < 85 && p.overtime_hours_month < threshold).length;
    const sortedClusters = [...(data?.clusters || [])].sort((a, b) => b.count - a.count);
    const topCluster = sortedClusters[0];
    return { total: pts.length, healthy, overload, coaching, threshold: threshold.toFixed(1), topCluster };
  }, [visiblePoints, data]);

  const clusterAdvice = (c: any) => {
    if (c.avg_overtime_hours >= 15) return 'Lembur tinggi — prioritaskan rotasi shift & tambahan tenaga bantuan.';
    if (c.avg_kpi >= 88) return 'Kinerja kuat & beban stabil — jadikan standar pembagian shift.';
    if (c.avg_kpi < 84) return 'KPI masih di bawah target — tinjau kebutuhan pelatihan & distribusi beban.';
    return 'Performa seimbang — lanjutkan pemantauan kapasitas rutin.';
  };

  return (
    <div>
      <PageHeader
        title="Segmentasi & Klastering Tenaga Kerja"
        subtitle={`Pengelompokan karyawan berdasarkan kinerja unit & beban lembur (${effectiveAll ? `Konsolidasi ${tenants.length} PT` : activeTenant?.name || 'Tenant Aktif'}).`}
        actions={
          <div className="flex flex-wrap gap-2">
            <select id="seg-k" value={clustersCount} onChange={(e) => setClustersCount(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="2">k = 2 Klaster</option>
              <option value="3">k = 3 Klaster</option>
              <option value="4">k = 4 Klaster</option>
            </select>
            <select id="seg-cluster-filter" value={clusterFilter} onChange={(e) => setClusterFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Klaster</option>
              {(data?.clusters || []).map((c: any) => (
                <option key={c.cluster_id} value={String(c.cluster_id)}>{c.label}</option>
              ))}
            </select>
            <select id="seg-branch-filter" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Cabang ({branchOptions.length})</option>
              {branchOptions.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat peta segmentasi klaster..." refreshLabel={effectiveAll ? 'Memproses segmentasi seluruh 17 PT...' : 'Menghitung ulang klaster...'}>
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-4 gap-4">
            <KpiCard label="Kualitas Pengelompokan" value={data.silhouette_score} hint="Skor Silhouette (makin dekat 1 makin rapi)" tone="success" />
            {data.clusters.map((c: any) => (
              <KpiCard key={c.cluster_id} label={c.label} value={`${c.count} SDM`} hint={`Rata KPI ${c.avg_kpi} · Lembur ${c.avg_overtime_hours} jam`} tone="cyan" />
            ))}
          </div>

          <ClusterScatterSvg points={visiblePoints} clusters={data.clusters} />

          {/* Plain-language Explanation for Laypeople */}
          {insightsSummary && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-light-on-surface">Cara Membaca &amp; Kesimpulan Peta</h3>
                <ul className="space-y-2 text-xs text-light-on-surface-variant list-disc pl-4">
                  <li>
                    <strong>Kelompok Terbesar:</strong> <strong>{insightsSummary.topCluster?.label}</strong> sebanyak <strong>{insightsSummary.topCluster?.count} SDM</strong> (rata-rata KPI {insightsSummary.topCluster?.avg_kpi} &amp; lembur {insightsSummary.topCluster?.avg_overtime_hours} jam/bln).
                  </li>
                  <li>
                    <strong className="text-emerald-700">Zona Sehat ({insightsSummary.healthy} SDM):</strong> Kinerja sudah di atas target 85 dengan jam lembur wajar (&lt; {insightsSummary.threshold} jam/bln).
                  </li>
                  <li>
                    <strong className="text-amber-700">Beban Lembur Tinggi ({insightsSummary.overload} SDM):</strong> Titik di area atas peta bekerja di atas rata-rata lembur ({insightsSummary.threshold} jam/bln) — perlu cek rotasi shift agar tidak kelelahan.
                  </li>
                  <li>
                    <strong className="text-sky-700">Perlu Pendampingan KPI ({insightsSummary.coaching} SDM):</strong> Lembur rendah tapi skor unit di bawah 85 — cocok untuk pembinaan atau penataan ulang target.
                  </li>
                </ul>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-light-on-surface">Ringkasan Tindakan Tiap Klaster</h3>
                <div className="space-y-2">
                  {data.clusters.map((c: any) => (
                    <div key={c.cluster_id} className="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-xs flex items-start gap-2.5">
                      <span className="w-3 h-3 rounded-full mt-0.5 shrink-0" style={{ backgroundColor: CLUSTER_PALETTE[c.cluster_id % CLUSTER_PALETTE.length] }} />
                      <div>
                        <div className="font-semibold text-light-on-surface">{c.label} ({c.count} SDM)</div>
                        <div className="text-light-on-surface-variant mt-0.5">{clusterAdvice(c)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Readable Top Sample Table */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <div className="px-4 py-3 border-b border-light-outline-variant flex justify-between items-center text-xs">
              <span className="font-semibold">Daftar Karyawan Terfilter ({visiblePoints.length} SDM)</span>
              <span className="text-light-on-surface-variant">Menampilkan maksimal 30 baris teratas berdasarkan lembur tertinggi</span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-light-surface-container-low uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-2.5">Nama Karyawan</th><th className="px-4 py-2.5">Cabang / PT</th><th className="px-4 py-2.5">Klaster</th><th className="px-4 py-2.5">Skor KPI</th><th className="px-4 py-2.5">Lembur/Bln</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {[...visiblePoints].sort((a, b) => b.overtime_hours_month - a.overtime_hours_month).slice(0, 30).map((p: any) => {
                  const cl = data.clusters.find((c: any) => c.cluster_id === p.cluster_id);
                  return (
                    <tr key={p.employee_id}>
                      <td className="px-4 py-2 font-medium">{p.full_name}</td>
                      <td className="px-4 py-2 text-light-on-surface-variant">{p.branch_name}</td>
                      <td className="px-4 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CLUSTER_PALETTE[p.cluster_id % CLUSTER_PALETTE.length] }} />
                          {cl?.label || `Klaster ${p.cluster_id + 1}`}
                        </span>
                      </td>
                      <td className="px-4 py-2 font-mono font-semibold">{p.kpi_score}</td>
                      <td className="px-4 py-2 font-mono">{p.overtime_hours_month} jam</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={{ ...data.metadata, limitations: data.ethics_notice }} />
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 8. Gudang Data, Feature Store & Model Registry (#5)
export function DataWarehousePage() {
  const { scopeKey } = useAuth();
  const { data, loading, error } = useApiQuery('/intelligence/data-warehouse', scopeKey);

  return (
    <div>
      <PageHeader title="Gudang Data, Feature Store & Model Registry" subtitle="Lapisan Medallion (Bronze/Silver/Gold), fitur model terversi, dan riwayat eksekusi prediksi." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat katalog feature store..." refreshLabel="Menyinkronkan metadata gudang data...">
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            {data.layers.map((l: any) => (
              <KpiCard key={l.layer} label={l.layer} value={`${l.records} rekaman`} hint={`Kesegaran: ${l.freshness}`} tone="cyan" />
            ))}
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <div className="px-4 py-3 border-b border-light-outline-variant text-sm font-semibold">Feature Store (workforce_features_v3)</div>
            <table className="w-full text-left text-xs">
              <thead className="bg-light-surface-container-low uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-2">Nama Fitur</th><th className="px-4 py-2">Entitas</th><th className="px-4 py-2">Tipe</th><th className="px-4 py-2">Dipakai Model</th><th className="px-4 py-2">TTL</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {data.features.map((f: any) => (
                  <tr key={f.name}><td className="px-4 py-2 font-mono font-semibold">{f.name}</td><td className="px-4 py-2">{f.entity}</td><td className="px-4 py-2 font-mono">{f.dtype}</td><td className="px-4 py-2">{f.models}</td><td className="px-4 py-2">{f.ttl}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}

// 9. Pemantauan Model ML (#13)
export function ModelMonitoringPage() {
  const { scopeKey, hasPermission } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [retrainingKey, setRetrainingKey] = useState<string | null>(null);
  const { data, loading, error: loadError, reload } = useApiQuery('/intelligence/models', scopeKey);
  const error = actionError || loadError;

  const retrain = async (modelKey: string) => {
    setActionError(null);
    setMsg(null);
    setRetrainingKey(modelKey);
    try {
      const res = await apiRequest<any>(`/intelligence/models/${modelKey}/retrain`, { method: 'POST' });
      setMsg(`Training job ${res.data.job_id} untuk ${modelKey} selesai (PSI drift diperbarui).`);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menjalankan retraining.');
    } finally {
      setRetrainingKey(null);
    }
  };

  return (
    <div>
      <PageHeader title="Pemantauan Model ML & Pergeseran Data" subtitle="Registri model produksi Python Data Science Engine, metrik evaluasi, dan PSI drift." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
      <DataLoadFrame loading={loading} hasData={Boolean(data)} loadingLabel="Memuat status model ML..." refreshLabel="Memperbarui metrik model ML...">
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <KpiCard label="Model Aktif" value={data.models.length} tone="success" />
            <KpiCard label="Prediksi Tersimpan" value={data.recent_runs.length} tone="cyan" />
            <KpiCard label="Max Drift (PSI)" value={Math.max(...data.models.map((m: any) => Number(m.drift_psi || 0))).toFixed(2)} />
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Model & Versi</th><th className="px-4 py-3">Metrik</th><th className="px-4 py-3">Drift (PSI)</th><th className="px-4 py-3">Pelatihan Terakhir</th><th className="px-4 py-3 text-right">Aksi</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {data.models.map((m: any) => (
                  <tr key={m.model_key}>
                    <td className="px-4 py-3 font-medium">{m.model_name} <span className="font-mono text-xs">v{m.model_version}</span><div className="text-xs text-light-on-surface-variant">{m.use_case}</div></td>
                    <td className="px-4 py-3 font-mono text-xs">{m.primary_metric_label}: {m.primary_metric_value}</td>
                    <td className="px-4 py-3 font-mono">{m.drift_psi}</td>
                    <td className="px-4 py-3 text-xs">{m.last_trained_at ? new Date(m.last_trained_at).toLocaleDateString('id-ID') : '-'}</td>
                    <td className="px-4 py-3 text-right">
                      {hasPermission('admin.system.manage') && (
                        <button
                          type="button"
                          disabled={retrainingKey === m.model_key}
                          onClick={() => retrain(m.model_key)}
                          className="px-3 py-1 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-60"
                        >
                          {retrainingKey === m.model_key ? 'Melatih...' : 'Latih Ulang'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </DataLoadFrame>
    </div>
  );
}
