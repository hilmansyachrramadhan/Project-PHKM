import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileDropzone, KpiCard, LoadingOverlay, LoadingPanel, LoadingSpinner, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, downloadAuthenticatedFile } from '../lib/api';

interface AiTabMeta {
  key: string;
  label: string;
  source: 'employees' | 'ai_details';
  status_group?: string;
  tone?: 'default' | 'success' | 'warning' | 'cyan';
}

interface AiTabDataState {
  rows: any[];
  total: number;
  page: number;
  loading: boolean;
}

export function AiDataAnalystPage() {
  const { activeTenant, hasPermission, allTenantsMode, scopeKey, tenants } = useAuth();
  const [question, setQuestion] = useState('Cabang mana yang memiliki jam lembur tertinggi?');
  const [result, setResult] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [analyzedAt, setAnalyzedAt] = useState<string | null>(null);
  const [showTrace, setShowTrace] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTabKey, setActiveTabKey] = useState<string>('summary');
  const [tabData, setTabData] = useState<Record<string, AiTabDataState>>({});

  const chips = [
    'Cabang mana yang memiliki jam lembur tertinggi?',
    'Berapa jumlah karyawan aktif per cabang?',
    'Bagaimana peringkat skor KPI kinerja cabang?',
    'Bagaimana ringkasan status kehadiran per cabang?',
    'Berapa total penjualan & transaksi per cabang?',
    'Bagaimana ringkasan pengajuan cuti per cabang?',
    'Bagaimana kondisi stok & inventaris per cabang?',
    ...(hasPermission('finance.budget.view') ? ['Bagaimana realisasi anggaran cabang?'] : []),
    ...(hasPermission('finance.payroll.view') ? ['Bagaimana ringkasan biaya payroll terakhir?'] : []),
  ];

  const loadDetailTab = async (intent: string, tabMeta: AiTabMeta, page = 1) => {
    setTabData((prev) => ({
      ...prev,
      [tabMeta.key]: { rows: prev[tabMeta.key]?.rows || [], total: prev[tabMeta.key]?.total || 0, page, loading: true },
    }));
    try {
      const url = tabMeta.source === 'employees'
        ? `/employees?status_group=${encodeURIComponent(tabMeta.status_group || 'active')}&per_page=100&page=${page}`
        : `/ai/details?intent=${encodeURIComponent(intent)}&tab=${encodeURIComponent(tabMeta.key)}&per_page=100&page=${page}`;
      const res = await apiRequest<any[]>(url);
      const mapped = tabMeta.source === 'employees'
        ? (res.data || []).map((emp: any) => ({
            employee_id: emp.id,
            nip: emp.employee_number,
            nama_karyawan: emp.full_name,
            cabang: emp.branch?.name || '-',
            departemen: emp.department?.name || '-',
            jabatan: emp.position?.title || emp.work_pattern,
            status: emp.status,
          }))
        : (res.data || []);
      setTabData((prev) => ({
        ...prev,
        [tabMeta.key]: {
          rows: mapped,
          total: Number(res.meta?.total ?? mapped.length),
          page: Number(res.meta?.page ?? page),
          loading: false,
        },
      }));
    } catch {
      setTabData((prev) => ({
        ...prev,
        [tabMeta.key]: { rows: prev[tabMeta.key]?.rows || [], total: prev[tabMeta.key]?.total || 0, page, loading: false },
      }));
    }
  };

  const ask = async (q: string) => {
    setError(null);
    setLoading(true);
    setActiveTabKey('summary');
    setTabData({});
    try {
      const res = await apiRequest<any>('/ai/ask', { method: 'POST', body: JSON.stringify({ question: q }) });
      setResult(res.data);
      setAnalyzedAt(new Date().toLocaleTimeString('id-ID'));
      const tabs: AiTabMeta[] = res.data?.detail_tabs || [];
      if (tabs.length > 0 && res.data?.intent) {
        await Promise.all(tabs.map((t) => loadDetailTab(res.data.intent, t, 1)));
      }
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Kueri ditolak.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setResult(null);
    setError(null);
    setAnalyzedAt(null);
    setActiveTabKey('summary');
    setTabData({});
  }, [scopeKey]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (question.trim()) ask(question.trim());
  };

  const scopeTitle = allTenantsMode ? `Semua PT (${tenants.length} PT)` : (activeTenant?.name || 'Tenant Aktif');
  const detailTabs: AiTabMeta[] = result?.detail_tabs || [];
  const selectedTabMeta = detailTabs.find((t) => t.key === activeTabKey);
  const currentDetailState = selectedTabMeta ? tabData[selectedTabMeta.key] : undefined;

  const tabButtonTone = (isActive: boolean, tone?: string) => {
    if (!isActive) return 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface';
    if (tone === 'success') return 'bg-emerald-700 text-white';
    if (tone === 'warning') return 'bg-amber-700 text-white';
    if (tone === 'cyan') return 'bg-cyan-700 text-white';
    return 'bg-light-primary text-white';
  };

  return (
    <div>
      <PageHeader
        title="Analis Data AI"
        subtitle={`Semantic Layer Read-Only (${scopeTitle}): hanya mengeksekusi template terverifikasi sesuai permission & data scope Anda.`}
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm font-medium">{error}</div>}

      <div className="flex flex-wrap gap-2 mb-4">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => setQuestion(chip)}
            className={`px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
              question === chip
                ? 'bg-light-primary text-white border-light-primary'
                : 'bg-light-surface-container-low border-light-outline-variant hover:bg-light-surface-container'
            }`}
          >
            {chip}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 mb-6">
        <input
          id="ai-question-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Tulis pertanyaan analitis..."
          className="flex-1 px-3 py-2 rounded border border-light-outline-variant bg-white text-sm"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-2"
        >
          {loading && <LoadingSpinner size="xs" className="border-white/30 border-t-white" />}
          <span>{loading ? 'Menjalankan...' : 'Analisis Sekarang'}</span>
        </button>
      </form>

      {loading && !result && <LoadingPanel label="Menjalankan analisis data AI..." rows={2} />}

      {!result && !loading && !error && (
        <div className="p-6 rounded-lg bg-light-surface-container-lowest border border-dashed border-light-outline-variant text-sm text-light-on-surface-variant text-center">
          Pilih contoh pertanyaan di atas atau ketik pertanyaan Anda, lalu klik tombol <strong>Analisis Sekarang</strong> untuk melihat hasilnya.
        </div>
      )}

      {result && (
        <LoadingOverlay active={loading} label="Menjalankan kueri analisis baru...">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">{result.summary}</div>
              {analyzedAt && <div className="text-[11px] text-light-on-surface-variant mt-0.5">Dianalisis pukul {analyzedAt} · {result.rows?.length ?? 0} baris ringkasan</div>}
            </div>
            <button type="button" onClick={() => setShowTrace((v) => !v)} className="text-xs font-semibold text-light-secondary hover:underline">
              {showTrace ? 'Sembunyikan Jejak Kueri' : `Jejak Terverifikasi (${result.duration_ms} ms)`}
            </button>
          </div>

          {result.explanation && (
            <div className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-secondary/25 text-xs text-light-on-surface space-y-1">
              <div className="font-semibold text-light-primary flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-light-secondary">info</span>
                <span>Penjelasan yang Sedang Dianalisis</span>
              </div>
              <p className="text-light-on-surface-variant leading-relaxed">{result.explanation}</p>
            </div>
          )}

          {showTrace && (
            <div className="p-3 rounded bg-light-primary text-light-inverse-on-surface font-mono text-xs">
              Template: {result.sql_template} · Intent: {result.intent} · {result.guardrail_note}
            </div>
          )}

          {detailTabs.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-light-outline-variant pb-3">
              <button
                type="button"
                id="ai-tab-summary"
                onClick={() => setActiveTabKey('summary')}
                className={`px-3 py-1.5 rounded text-xs font-semibold ${tabButtonTone(activeTabKey === 'summary')}`}
              >
                Ringkasan Cabang / Unit ({(result.rows || []).length})
              </button>
              {detailTabs.map((t) => {
                const st = tabData[t.key];
                return (
                  <button
                    key={t.key}
                    type="button"
                    id={`ai-tab-${t.key}`}
                    onClick={() => setActiveTabKey(t.key)}
                    className={`px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 ${tabButtonTone(activeTabKey === t.key, t.tone)}`}
                  >
                    {st?.loading && <LoadingSpinner size="xs" />}
                    <span>{t.label} ({st?.total ?? 0})</span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedTabMeta && currentDetailState ? (
            <div className="space-y-3">
              {currentDetailState.loading ? (
                <LoadingPanel label={`Memuat rincian ${selectedTabMeta.label}...`} rows={4} />
              ) : currentDetailState.rows.length === 0 ? (
                <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface-variant">
                  Tidak ada data pada tab <strong>{selectedTabMeta.label}</strong> dalam cakupan akses Anda.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-light-surface-container-low uppercase text-light-on-surface-variant">
                        <tr>
                          {Object.keys(currentDetailState.rows[0])
                            .filter((k) => k !== 'employee_id')
                            .map((k) => (
                              <th key={k} className="px-3 py-2.5">{k.replace(/_/g, ' ')}</th>
                            ))}
                          {currentDetailState.rows[0]?.employee_id !== undefined && (
                            <th className="px-3 py-2.5 text-right">Profil</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {currentDetailState.rows.map((row: Record<string, unknown>, idx: number) => (
                          <tr key={idx} className="hover:bg-light-surface-container-low/50">
                            {Object.entries(row)
                              .filter(([k]) => k !== 'employee_id')
                              .map(([k, val], i) => (
                                <td key={i} className="px-3 py-2">
                                  {k === 'status' || k === 'kategori' ? (
                                    <StatusBadge status={String(val ?? '-')} />
                                  ) : (
                                    <span className={k === 'nip' || k.endsWith('_idr') || k.endsWith('_pct') || typeof val === 'number' ? 'font-mono font-medium' : ''}>
                                      {String(val ?? '-')}
                                    </span>
                                  )}
                                </td>
                              ))}
                            {row.employee_id !== undefined && (
                              <td className="px-3 py-2 text-right">
                                <Link to={`/profil-karyawan?id=${row.employee_id}`} className="font-semibold text-light-secondary hover:underline">
                                  Detail
                                </Link>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between text-xs text-light-on-surface-variant pt-1">
                    <span>Menampilkan {currentDetailState.rows.length} dari {currentDetailState.total} baris</span>
                    {currentDetailState.total > 100 && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={currentDetailState.page <= 1}
                          onClick={() => loadDetailTab(result.intent, selectedTabMeta, currentDetailState.page - 1)}
                          className="px-3 py-1 rounded border border-light-outline-variant disabled:opacity-50"
                        >
                          Sebelumnya
                        </button>
                        <button
                          type="button"
                          disabled={currentDetailState.page * 100 >= currentDetailState.total}
                          onClick={() => loadDetailTab(result.intent, selectedTabMeta, currentDetailState.page + 1)}
                          className="px-3 py-1 rounded border border-light-outline-variant disabled:opacity-50"
                        >
                          Berikutnya
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              {(result.rows || []).length === 0 ? (
                <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface-variant">
                  Belum ada baris data pada topik ini untuk tenant {scopeTitle}.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                    <tr>
                      {Object.keys(result.rows[0]).map((k) => (
                        <th key={k} className="px-4 py-2">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {result.rows.map((row: Record<string, unknown>, idx: number) => (
                      <tr key={idx}>
                        {Object.values(row).map((val, i) => (
                          <td key={i} className="px-4 py-2 font-mono text-xs">{String(val ?? '-')}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
        </LoadingOverlay>
      )}
    </div>
  );
}

export function BranchIntelligencePage() {
  const { scopeKey } = useAuth();
  const [branches, setBranches] = useState<any[]>([]);
  const [region, setRegion] = useState('');
  const [preset, setPreset] = useState('Umum');

  useEffect(() => {
    apiRequest<{ branches: any[] }>('/analytics/executive').then((r) => setBranches(r.data.branches));
  }, [scopeKey]);

  const computePresetScore = (b: any) => {
    const base = parseFloat(b.kpi_score || '85');
    if (preset === 'Manufaktur & Pabrik') {
      const att = Number(b.attendance_rate ?? 95);
      return ((base * 0.65) + (att * 0.35)).toFixed(1);
    }
    if (preset === 'Ritel & Layanan') {
      const att = Number(b.attendance_rate ?? 95);
      return ((base * 0.75) + (att * 0.25)).toFixed(1);
    }
    return base.toFixed(1);
  };

  const filtered = branches.filter((b) => !region || b.region === region);
  const regions = Array.from(new Set(branches.map((b) => b.region)));

  return (
    <div>
      <PageHeader
        title="Intelijen Cabang & Organisasi"
        subtitle={`Perbandingan performa lintas cabang · Preset KPI: ${preset}`}
        actions={
          <div className="flex gap-2">
            <select id="kpi-preset" value={preset} onChange={(e) => setPreset(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="Umum">Model KPI: Umum</option>
              <option value="Manufaktur & Pabrik">Manufaktur & Pabrik</option>
              <option value="Ritel & Layanan">Ritel & Layanan</option>
            </select>
            <select id="branch-region" value={region} onChange={(e) => setRegion(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
              <option value="">Semua Wilayah</option>
              {regions.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
            </select>
          </div>
        }
      />

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Cabang</th><th className="px-4 py-3">Wilayah</th><th className="px-4 py-3">Karyawan</th><th className="px-4 py-3">Skor KPI</th><th className="px-4 py-3 text-right">Aksi</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {filtered.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                <td className="px-4 py-3 font-medium">{b.name}</td>
                <td className="px-4 py-3 text-xs">{b.city} · {b.region}</td>
                <td className="px-4 py-3 tabular-nums">{b.employees_count}</td>
                <td className="px-4 py-3 font-semibold tabular-nums">{computePresetScore(b)}</td>
                <td className="px-4 py-3 text-right">
                  <Link to={`/akar-masalah-cabang?branch=${b.id}`} className="text-xs font-semibold text-light-secondary hover:underline">
                    Bedah Akar
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BranchRootCausePage() {
  const { scopeKey } = useAuth();
  const [params] = useSearchParams();
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    apiRequest<{ branches: any[] }>('/analytics/executive').then((r) => {
      setBranches(r.data.branches);
      const qBranch = params.get('branch');
      const match = qBranch && r.data.branches.find((b) => String(b.id) === qBranch);
      if (match) setSelectedId(String(match.id));
      else if (r.data.branches[0]) setSelectedId(String(r.data.branches[0].id));
    });
  }, [params, scopeKey]);

  const current = branches.find((b) => String(b.id) === selectedId) || branches[0];
  const score = current ? parseFloat(current.kpi_score) : 0;
  const isWarning = score < 85;

  return (
    <div>
      <PageHeader
        title={`Analisis Akar Masalah: ${current?.name || '...'}`}
        subtitle="Seluruh kartu diagnostik, tren, dan rekomendasi diperbarui dinamis sesuai cabang terpilih."
        actions={
          <select id="rca-branch" value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="px-3 py-1.5 rounded border border-light-outline-variant text-sm bg-white">
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.kpi_score})</option>)}
          </select>
        }
      />
      {current && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-4 gap-4">
            <KpiCard label="Skor KPI Cabang" value={current.kpi_score} tone={isWarning ? 'warning' : 'success'} />
            <KpiCard label="Jumlah Karyawan" value={current.employees_count} hint={`${current.city} · ${current.region}`} />
            <KpiCard label="Status Operasional" value={isWarning ? 'Waspada' : 'Optimal'} tone={isWarning ? 'warning' : 'success'} />
            <KpiCard label="Tindakan Prioritas" value={isWarning ? 'Penyeimbangan Shift' : 'Pertahankan SLA'} tone="cyan" />
          </div>

          <div className="grid md:grid-cols-4 gap-4">
            {[
              { step: '1. Gejala KPI', desc: `Skor ${current.name} tercatat ${current.kpi_score} (${isWarning ? 'di bawah target 85' : 'memenuhi target'}).` },
              { step: '2. Beban Kerja', desc: `${current.employees_count} SDM aktif menangani beban operasional wilayah ${current.region}.` },
              { step: '3. Faktor Utama', desc: isWarning ? 'Tekanan jam lembur & kesenjangan sertifikasi shift.' : 'Kehadiran stabil dan distribusi shift seimbang.' },
              { step: '4. Rekomendasi', desc: isWarning ? 'Jalankan penjadwalan shift draft & tinjau rekrutmen cabang.' : 'Jadikan benchmark praktik terbaik lintas cabang.' },
            ].map((c) => (
              <div key={c.step} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
                <div className="text-xs font-semibold text-light-secondary uppercase">{c.step}</div>
                <p className="text-xs text-light-on-surface-variant mt-2">{c.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function IntegrationsPage() {
  const { scopeKey, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<any[]>([]);

  const load = () => apiRequest<any[]>('/integrations').then((r) => setItems(r.data));
  useEffect(() => { load(); }, [scopeKey]);

  const syncAll = async () => {
    try {
      const res = await apiRequest<any[]>('/integrations/sync', { method: 'POST' });
      setItems(res.data);
      showToast(`Sinkronisasi selesai pada ${new Date().toLocaleTimeString('id-ID')}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal melakukan sinkronisasi.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Integrasi Data & Koneksi API"
        subtitle="Status konektor ERP, mesin presensi biometrik, dan sistem operasional."
        actions={
          hasPermission('admin.system.manage') && (
            <button type="button" onClick={syncAll} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              Sinkronkan Semua
            </button>
          )
        }
      />
      <div className="grid md:grid-cols-3 gap-4">
        {items.map((conn) => (
          <div key={conn.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-2">
            <div className="flex justify-between items-start">
              <div className="font-semibold text-sm">{conn.provider}</div>
              <StatusBadge status={conn.status} />
            </div>
            <div className="text-xs text-light-on-surface-variant">{conn.category} · Frekuensi: {conn.sync_frequency}</div>
            <div className="text-xs font-mono">Rekaman tersinkron: {conn.records_synced}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ImportWizardPage() {
  const { scopeKey, activeTenant } = useAuth();
  const { showToast } = useToast();
  const [batches, setBatches] = useState<any[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = () => apiRequest<any[]>('/imports').then((r) => setBatches(r.data));
  useEffect(() => { load(); }, [scopeKey]);

  const handleDownloadTemplate = async () => {
    try {
      await downloadAuthenticatedFile('/imports/template', 'template-impor-karyawan.xlsx');
      showToast('Template Excel karyawan (.xlsx) berhasil diunduh.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh template.', 'error');
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!excelFile) {
      showToast('Pilih file Excel (.xlsx) atau CSV terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append('file', excelFile);
      const res = await apiRequest<any>('/imports/stage', { method: 'POST', body });
      setUploadOpen(false);
      setExcelFile(null);
      showToast(`Batch "${res.data.source_name}" tervalidasi (${res.data.valid_rows}/${res.data.total_rows} valid).`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah file Excel.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const stageSample = async () => {
    try {
      await apiRequest('/imports/stage', {
        method: 'POST',
        body: JSON.stringify({
          source_name: `impor_karyawan_${Date.now()}.csv`,
          rows: [
            { employee_number: `EMP-IMP-${Math.floor(Math.random() * 900 + 100)}`, full_name: 'Karyawan Impor Baru', email: 'impor@nusantara.co.id', branch_code: 'BR-01', department_code: 'DEPT-01' },
          ],
        }),
      });
      showToast('Batch staging berhasil divalidasi dan siap di-commit.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal staging.', 'error');
    }
  };

  const commitBatch = async (id: number) => {
    try {
      const res = await apiRequest('/imports/' + id + '/commit', { method: 'POST' });
      showToast(`Batch #${id} berhasil di-commit ke database (${res.meta.inserted_rows ?? 0} baris masuk).`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal commit.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Wizard Impor & Kualitas Data"
        subtitle="Pipeline staging, deteksi duplikat, pratinjau validasi, dan commit transaksional."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">description</span>
              Template Excel
            </button>
            <button
              type="button"
              onClick={() => { setExcelFile(null); setUploadOpen(true); }}
              className="px-3 py-2 rounded-lg bg-light-primary text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">upload_file</span>
              Import Excel
            </button>
            <button type="button" onClick={stageSample} className="px-3 py-2 rounded-lg border border-light-secondary text-light-secondary bg-white text-xs font-semibold">
              + Uji Staging Batch Baru
            </button>
          </div>
        }
      />

      <div className="space-y-4">
        {batches.map((b) => (
          <div key={b.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="font-semibold text-sm">{b.source_name}</div>
                <div className="text-xs text-light-on-surface-variant">Valid: {b.valid_rows}/{b.total_rows} · Error: {b.error_rows}</div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={b.status} />
                {b.status !== 'committed' && (
                  <button type="button" onClick={() => commitBatch(b.id)} className="px-3 py-1.5 rounded bg-light-secondary text-white text-xs font-semibold">
                    Commit ke Operasional
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <SlideDrawer
        open={uploadOpen}
        title="Import Excel Karyawan (Staging)"
        subtitle={activeTenant ? `Target PT: ${activeTenant.name}` : 'Wizard Impor'}
        onClose={() => setUploadOpen(false)}
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4 text-sm">
          <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs space-y-2">
            <div className="font-semibold text-light-on-surface">Gunakan Template Resmi agar Kolom 100% Sesuai:</div>
            <p className="text-light-on-surface-variant">
              Urutan kolom: Employee Number, Full Name, Email, Branch Code, Department Code.
            </p>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 rounded bg-white border border-light-outline-variant font-semibold inline-flex items-center gap-1.5 hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[15px]">description</span>
              Download Template (.xlsx)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">File Excel (.xlsx) atau CSV (.csv) · Maks. 1 File, 5 MB</label>
            <FileDropzone
              accept=".xlsx,.csv"
              file={excelFile}
              onSelect={(picked) => setExcelFile(picked)}
              onDelete={() => setExcelFile(null)}
              onError={(msg) => showToast(msg, 'error')}
              promptText="Klik di tengah kotak ini untuk upload file Excel / CSV"
              hintText="Format XLSX atau CSV · Maksimal 1 file (5 MB)"
              disabled={submitting}
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold disabled:opacity-50">
              {submitting ? 'Memvalidasi...' : 'Upload & Validasi Staging'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
}
