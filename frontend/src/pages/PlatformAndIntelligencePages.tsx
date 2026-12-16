import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KpiCard, PageHeader, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function AiDataAnalystPage() {
  const [question, setQuestion] = useState('Cabang mana yang memiliki jam lembur tertinggi?');
  const [result, setResult] = useState<any | null>(null);
  const [showTrace, setShowTrace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (q: string) => {
    setError(null);
    try {
      const res = await apiRequest('/ai/ask', { method: 'POST', body: JSON.stringify({ question: q }) });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Kueri ditolak.');
    }
  };

  useEffect(() => { ask(question); }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (question.trim()) ask(question);
  };

  return (
    <div>
      <PageHeader
        title="Analis Data AI"
        subtitle="Semantic Layer Read-Only: hanya mengeksekusi template terverifikasi sesuai permission & data scope Anda."
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm font-medium">{error}</div>}

      <div className="flex flex-wrap gap-2 mb-4">
        {[
          'Cabang mana yang memiliki jam lembur tertinggi?',
          'Berapa jumlah karyawan aktif per cabang?',
          'Bagaimana ringkasan biaya payroll terakhir?',
        ].map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => { setQuestion(chip); ask(chip); }}
            className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-xs font-medium hover:bg-light-surface-container"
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
        <button type="submit" className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
          Analisis Sekarang
        </button>
      </form>

      {result && (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">{result.summary}</div>
            <button type="button" onClick={() => setShowTrace((v) => !v)} className="text-xs font-semibold text-light-secondary hover:underline">
              {showTrace ? 'Sembunyikan Jejak Kueri' : `Jejak Terverifikasi (${result.duration_ms} ms)`}
            </button>
          </div>
          {showTrace && (
            <div className="p-3 rounded bg-light-primary text-light-inverse-on-surface font-mono text-xs">
              Template: {result.sql_template} · Intent: {result.intent} · {result.guardrail_note}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
                <tr>
                  {Object.keys(result.rows?.[0] || { info: 'Hasil' }).map((k) => (
                    <th key={k} className="px-4 py-2">{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {(result.rows || []).map((row: Record<string, unknown>, idx: number) => (
                  <tr key={idx}>
                    {Object.values(row).map((val, i) => (
                      <td key={i} className="px-4 py-2 font-mono text-xs">{String(val ?? '-')}</td>
                    ))}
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

export function BranchIntelligencePage() {
  const [branches, setBranches] = useState<any[]>([]);
  const [region, setRegion] = useState('');
  const [preset, setPreset] = useState('Umum');

  useEffect(() => {
    apiRequest<{ branches: any[] }>('/analytics/executive').then((r) => setBranches(r.data.branches));
  }, []);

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
                <td className="px-4 py-3 font-semibold tabular-nums">{b.kpi_score}</td>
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
  }, [params]);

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
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => apiRequest<any[]>('/integrations').then((r) => setItems(r.data));
  useEffect(() => { load(); }, []);

  const syncAll = async () => {
    const res = await apiRequest<any[]>('/integrations/sync', { method: 'POST' });
    setItems(res.data);
    setMsg(`Sinkronisasi selesai pada ${new Date().toLocaleTimeString('id-ID')}.`);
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
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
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
  const [batches, setBatches] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => apiRequest<any[]>('/imports').then((r) => setBatches(r.data));
  useEffect(() => { load(); }, []);

  const stageSample = async () => {
    setError(null);
    try {
      await apiRequest('/imports/stage', {
        method: 'POST',
        body: JSON.stringify({
          source_name: `impor_karyawan_${Date.now()}.csv`,
          rows: [
            { employee_number: `EMP-IMP-${Math.floor(Math.random() * 900 + 100)}`, full_name: 'Karyawan Impor Baru', email: 'impor@nusantara.co.id', branch_code: 'ID-JKT', department_code: 'IT' },
          ],
        }),
      });
      setMsg('Batch staging berhasil divalidasi dan siap di-commit.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal staging.');
    }
  };

  const commitBatch = async (id: number) => {
    setError(null);
    try {
      const res = await apiRequest('/imports/' + id + '/commit', { method: 'POST' });
      setMsg(`Batch #${id} berhasil di-commit ke database (${res.meta.inserted_rows ?? 0} baris masuk).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal commit.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Wizard Impor & Kualitas Data"
        subtitle="Pipeline staging, deteksi duplikat, pratinjau validasi, dan commit transaksional."
        actions={
          <button type="button" onClick={stageSample} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
            + Uji Staging Batch Baru
          </button>
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm">{error}</div>}
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}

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
    </div>
  );
}
