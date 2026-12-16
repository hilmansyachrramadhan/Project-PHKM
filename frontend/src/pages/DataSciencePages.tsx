import { useCallback, useEffect, useState } from 'react';
import { ClusterScatterSvg, ForecastSvgChart, MetadataBanner } from '../components/AnalyticsCharts';
import { KpiCard, PageHeader, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr } from '../lib/api';

// 1. Deteksi Anomali Operasional (#3)
export function AnomalyDetectionPage() {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest('/intelligence/anomalies').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader title="Deteksi Anomali Kehadiran, Lembur & Biaya" subtitle="Model IsolationForest + Robust Z-Score (hanya sinyal investigasi, bukan tuduhan pelanggaran)." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
                {data.anomalies.map((a: any, i: number) => (
                  <tr key={i}>
                    <td className="px-4 py-3 font-medium">{a.location}<div className="text-xs text-light-on-surface-variant">{a.type}</div></td>
                    <td className="px-4 py-3 font-mono font-semibold">{a.z_score} SD</td>
                    <td className="px-4 py-3 text-xs">{a.explanation}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.severity === 'Kritis' ? 'error' : 'warning'} /></td>
                  </tr>
                ))}
                {data.anomalies.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-xs">Tidak ada anomali signifikan dalam scope Anda.</td></tr>}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={data.metadata} />
        </>
      )}
    </div>
  );
}

// 2. Prediksi Turnover Karyawan (#19)
export function TurnoverRiskPage() {
  const [horizon, setHorizon] = useState('90');
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest(`/intelligence/turnover-risk?horizon_days=${horizon}`).then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, [horizon]);

  return (
    <div>
      <PageHeader
        title="Prediksi Risiko Turnover Karyawan"
        subtitle="Analisis faktor organisasi terkait atrisi (dilarang untuk pemecatan atau sanksi otomatis)."
        actions={
          <select id="turnover-horizon" value={horizon} onChange={(e) => setHorizon(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
            <option value="30">Horizon: 30 Hari ke Depan</option>
            <option value="90">Horizon: 90 Hari ke Depan</option>
          </select>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
                {data.risk_rows.map((r: any) => (
                  <tr key={r.employee_id}>
                    <td className="px-4 py-3 font-medium">{r.full_name}<div className="text-xs text-light-on-surface-variant">{r.branch_name}</div></td>
                    <td className="px-4 py-3 font-mono">{r.risk_score}</td>
                    <td className="px-4 py-3 text-xs">{r.primary_driver}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.risk_band === 'Tinggi' ? 'error' : r.risk_band === 'Sedang' ? 'warning' : 'active'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={{ ...data.metadata, limitations: data.ethics_notice }} />
        </div>
      )}
    </div>
  );
}

// 3. Peramalan Kebutuhan SDM (#16)
export function WorkforceForecastPage() {
  const [region, setRegion] = useState('');
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = region ? `?region=${encodeURIComponent(region)}` : '';
    apiRequest(`/intelligence/workforce-forecast${q}`).then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, [region]);

  return (
    <div>
      <PageHeader
        title="Peramalan Kebutuhan SDM"
        subtitle="Proyeksi kebutuhan staffing berbasis Ridge Time-Series & interval keyakinan 95%."
        actions={
          <select id="wf-region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
            <option value="">Semua Wilayah</option>
            <option value="Jabodetabek">Wilayah Jabodetabek</option>
            <option value="Jawa Barat">Wilayah Jawa Barat</option>
            <option value="Jawa Timur">Wilayah Jawa Timur</option>
          </select>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
    </div>
  );
}

// 4. Peramalan Biaya Penggajian (#15)
export function PayrollForecastPage() {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest('/intelligence/payroll-forecast').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader title="Peramalan Biaya Penggajian & Lembur" subtitle="Proyeksi beban payroll bulanan (bukan pengganti kalkulasi transaksi payroll Laravel)." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
    </div>
  );
}

// 5. Peramalan Produktivitas (#17)
export function ProductivityForecastPage() {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest('/intelligence/productivity-forecast').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader title="Peramalan Indeks Produktivitas Organisasi" subtitle="Proyeksi indeks produktivitas mempertimbangkan cakupan shift & beban lembur." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
    </div>
  );
}

// 6. Prediksi Kinerja Cabang (#18)
export function BranchPerformancePredPage() {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest('/intelligence/branch-performance').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader title="Prediksi Kinerja Cabang & Unit Operasional" subtitle="Aktual vs Prediksi Indeks Kinerja 90 Hari ke Depan." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      {data && (
        <>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr><th className="px-4 py-3">Cabang</th><th className="px-4 py-3">Aktual</th><th className="px-4 py-3">Prediksi 90 Hari</th><th className="px-4 py-3">Faktor Penentu</th><th className="px-4 py-3">Prospek</th></tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {data.branches.map((b: any) => (
                  <tr key={b.branch_id}>
                    <td className="px-4 py-3 font-medium">{b.branch_name}<div className="text-xs text-light-on-surface-variant">{b.region}</div></td>
                    <td className="px-4 py-3 font-mono">{b.actual_kpi}</td>
                    <td className="px-4 py-3 font-mono font-semibold">{b.predicted_kpi_90d} ({b.delta >= 0 ? `+${b.delta}` : b.delta})</td>
                    <td className="px-4 py-3 text-xs">{b.driver}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.outlook === 'Positif' ? 'active' : 'warning'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MetadataBanner metadata={data.metadata} />
        </>
      )}
    </div>
  );
}

// 7. Segmentasi Tenaga Kerja (#24)
export function WorkforceSegmentationPage() {
  const [clustersCount, setClustersCount] = useState('3');
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest(`/intelligence/segmentation?n_clusters=${clustersCount}`).then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, [clustersCount]);

  return (
    <div>
      <PageHeader
        title="Segmentasi & Klastering Tenaga Kerja"
        subtitle="K-Means Clustering pola kerja & beban lembur (non-evaluatif, hanya untuk perencanaan kapasitas)."
        actions={
          <select id="seg-k" value={clustersCount} onChange={(e) => setClustersCount(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
            <option value="2">k = 2 Klaster</option>
            <option value="3">k = 3 Klaster</option>
            <option value="4">k = 4 Klaster</option>
          </select>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      {data && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-4 gap-4">
            <KpiCard label="Silhouette Score" value={data.silhouette_score} tone="success" />
            {data.clusters.map((c: any) => (
              <KpiCard key={c.cluster_id} label={c.label} value={`${c.count} SDM`} hint={`Rata KPI ${c.avg_kpi} · Lembur ${c.avg_overtime_hours} jam`} tone="cyan" />
            ))}
          </div>
          <ClusterScatterSvg points={data.points} />
          <MetadataBanner metadata={{ ...data.metadata, limitations: data.ethics_notice }} />
        </div>
      )}
    </div>
  );
}

// 8. Gudang Data, Feature Store & Model Registry (#5)
export function DataWarehousePage() {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest('/intelligence/data-warehouse').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader title="Gudang Data, Feature Store & Model Registry" subtitle="Lapisan Medallion (Bronze/Silver/Gold), fitur model terversi, dan riwayat eksekusi prediksi." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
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
    </div>
  );
}

// 9. Pemantauan Model ML (#13)
export function ModelMonitoringPage() {
  const { hasPermission } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiRequest('/intelligence/models').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  const retrain = async (modelKey: string) => {
    setError(null);
    setMsg(null);
    try {
      const res = await apiRequest<any>(`/intelligence/models/${modelKey}/retrain`, { method: 'POST' });
      setMsg(`Training job ${res.data.job_id} untuk ${modelKey} selesai (PSI drift diperbarui).`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan retraining.');
    }
  };

  return (
    <div>
      <PageHeader title="Pemantauan Model ML & Pergeseran Data" subtitle="Registri model produksi Python Data Science Engine, metrik evaluasi, dan PSI drift." />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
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
                        <button type="button" onClick={() => retrain(m.model_key)} className="px-3 py-1 rounded bg-light-primary text-white text-xs font-semibold">
                          Latih Ulang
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
    </div>
  );
}
