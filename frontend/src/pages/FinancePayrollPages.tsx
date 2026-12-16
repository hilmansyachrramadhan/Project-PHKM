import { useCallback, useEffect, useState } from 'react';
import { KpiCard, PageHeader, SlideDrawer, StatusBadge } from '../components/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatIdr } from '../lib/api';

export function PayrollValidationPage() {
  const { activeTenant, hasPermission } = useAuth();
  const [runs, setRuns] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [rRes, pRes] = await Promise.all([
      apiRequest<any[]>('/payroll/runs'),
      apiRequest<any[]>('/payroll/periods'),
    ]);
    setRuns(rRes.data);
    setPeriods(pRes.data);
    const openPeriod = pRes.data.find((p) => p.status === 'open') || pRes.data[0];
    if (openPeriod) setSelectedPeriodId(String(openPeriod.id));
  }, [activeTenant?.id]);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  const runAction = async (path: string, body?: Record<string, unknown>, successText?: string) => {
    setError(null);
    setMsg(null);
    try {
      await apiRequest(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      setMsg(successText || 'Aksi payroll berhasil dijalankan.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aksi ditolak backend.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Proses & Validasi Penggajian"
        subtitle="Separation of Duties: penghitung payroll tidak boleh menyetujui run yang ia hitung sendiri."
        actions={
          hasPermission('finance.payroll.prepare') && periods.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Pilih periode payroll"
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-light-outline-variant text-xs bg-white"
              >
                {periods.map((p) => (
                  <option key={p.id} value={String(p.id)}>{p.name} ({p.status})</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => runAction('/payroll/runs', { payroll_period_id: Number(selectedPeriodId || periods[0].id) }, 'Draft payroll run baru disiapkan.')}
                className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold"
              >
                + Siapkan Run Baru
              </button>
            </div>
          )
        }
      />
      {error && <div className="p-3 mb-4 rounded bg-light-error-container text-light-error text-sm font-medium">{error}</div>}
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm font-medium">{msg}</div>}

      <div className="space-y-4">
        {runs.map((run) => (
          <div key={run.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-light-outline-variant">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-semibold text-base">{run.run_number}</span>
                  <StatusBadge status={run.status} />
                </div>
                <div className="text-xs text-light-on-surface-variant mt-1">
                  Periode: {run.period?.name} · {run.employee_count} karyawan · Bruto: <strong>{formatIdr(run.total_gross)}</strong> · Netto: <strong>{formatIdr(run.total_net)}</strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {hasPermission('finance.payroll.calculate') && run.status !== 'paid' && (
                  <button
                    type="button"
                    onClick={() => runAction(`/payroll/runs/${run.id}/calculate`, undefined, `Kalkulasi ${run.run_number} selesai.`)}
                    className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low"
                  >
                    Hitung Payroll
                  </button>
                )}
                {hasPermission('finance.payroll.approve') && ['calculated', 'validated'].includes(run.status) && (
                  <button
                    type="button"
                    onClick={() => runAction(`/payroll/runs/${run.id}/approve`, { reason: 'Verifikasi validasi finance' }, `${run.run_number} disetujui.`)}
                    className="px-3 py-1.5 rounded bg-light-secondary text-white text-xs font-semibold"
                  >
                    Setujui Run (Approve)
                  </button>
                )}
                {hasPermission('finance.payroll.pay') && run.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => runAction(`/payroll/runs/${run.id}/payments`, { idempotency_key: `PAY-${run.id}-${Date.now()}` }, `${run.run_number} dibayar & slip gaji dibuat.`)}
                    className="px-3 py-1.5 rounded bg-light-success text-white text-xs font-semibold"
                  >
                    Proses Pembayaran
                  </button>
                )}
              </div>
            </div>

            {run.items?.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-light-on-surface-variant uppercase">
                    <tr>
                      <th className="py-2 pr-4">Karyawan</th>
                      <th className="py-2 pr-4">Gaji Pokok</th>
                      <th className="py-2 pr-4">Tunjangan & Lembur</th>
                      <th className="py-2 pr-4">PPh 21 & BPJS</th>
                      <th className="py-2 pr-4">Take Home Pay</th>
                      <th className="py-2">Temuan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {run.items.map((it: any) => (
                      <tr key={it.id}>
                        <td className="py-2 pr-4 font-medium">{it.employee?.full_name}</td>
                        <td className="py-2 pr-4 tabular-nums">{formatIdr(it.base_salary)}</td>
                        <td className="py-2 pr-4 tabular-nums">{formatIdr(Number(it.allowances) + Number(it.overtime_pay))}</td>
                        <td className="py-2 pr-4 tabular-nums text-light-error">-{formatIdr(Number(it.tax_pph21) + Number(it.bpjs_deduction))}</td>
                        <td className="py-2 pr-4 tabular-nums font-semibold">{formatIdr(it.net_pay)}</td>
                        <td className="py-2">{it.anomalies ? <StatusBadge status={it.anomalies.join(', ')} /> : 'Valid'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SalaryStructurePage() {
  const { activeTenant } = useAuth();
  const [tab, setTab] = useState<'grade' | 'allowance' | 'tax'>('grade');
  const [budgets, setBudgets] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);

  useEffect(() => {
    apiRequest<{ budgets: any[]; expenses: any[] }>('/budgets').then((r) => {
      setBudgets(r.data.budgets);
      setExpenses(r.data.expenses);
    }).catch(() => {});
  }, [activeTenant?.id]);

  return (
    <div>
      <PageHeader title="Struktur Gaji, Lembur & Pajak" subtitle="Konfigurasi regulasi Indonesia (PPh 21 TER, BPJS, Kepmenaker No. 102) & anggaran SDM." />
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 mb-6">
        <div className="flex gap-2 border-b border-light-outline-variant pb-3 mb-4">
          {(['grade', 'allowance', 'tax'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${tab === t ? 'bg-light-primary text-white' : 'bg-light-surface-container-low'}`}
            >
              {t === 'grade' ? 'Struktur Gaji & Grade' : t === 'allowance' ? 'Tunjangan & Potongan' : 'Aturan Lembur & Pajak'}
            </button>
          ))}
        </div>

        {tab === 'grade' && (
          <div className="grid sm:grid-cols-3 gap-4">
            <KpiCard label="Grade L3 (Staff)" value="Rp 6,5 – 9,5 jt" />
            <KpiCard label="Grade L4 (Supervisor)" value="Rp 9,0 – 15,0 jt" />
            <KpiCard label="Grade L5 (Senior/Manager)" value="Rp 14,0 – 25,0 jt" />
          </div>
        )}
        {tab === 'allowance' && (
          <div className="text-sm space-y-2">
            <div>• Tunjangan Tetap & Transportasi: <strong>15%</strong> dari gaji pokok per kebijakan tenant.</div>
            <div>• Iuran BPJS Kesehatan & Ketenagakerjaan (porsi pekerja): <strong>3%</strong> dari gaji pokok.</div>
          </div>
        )}
        {tab === 'tax' && (
          <div className="text-sm space-y-2">
            <div>• Skema PPh 21 Tarif Efektif Rata-rata (TER) sesuai konfigurasi wilayah hukum Indonesia.</div>
            <div>• Pengali lembur mengacu pada Kepmenaker No. 102/MEN/VI/2004 (1.5x jam pertama, 2x jam berikutnya).</div>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
          <h2 className="text-sm font-semibold mb-3">Anggaran Terdaftar ({budgets.length})</h2>
          {budgets.map((b) => (
            <div key={b.id} className="py-2 border-b last:border-0 border-light-outline-variant flex justify-between text-xs">
              <span>{b.name}</span>
              <span className="font-semibold tabular-nums">{formatIdr(b.actual_spent)} / {formatIdr(b.allocated_amount)}</span>
            </div>
          ))}
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
          <h2 className="text-sm font-semibold mb-3">Pengajuan Biaya ({expenses.length})</h2>
          {expenses.map((ex) => (
            <div key={ex.id} className="py-2 border-b last:border-0 border-light-outline-variant flex justify-between text-xs">
              <span>{ex.title}</span>
              <span className="font-semibold tabular-nums">{formatIdr(ex.amount)} ({ex.status})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PayslipsPage() {
  const { activeTenant, hasPermission } = useAuth();
  const [slips, setSlips] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => apiRequest<any[]>('/payslips').then((r) => setSlips(r.data));
  useEffect(() => { load(); }, [activeTenant?.id]);

  const distribute = async () => {
    const res = await apiRequest<{ released_count: number }>('/payslips/distribute', { method: 'POST' });
    setMsg(`${res.data.released_count} slip gaji berhasil dirilis ke karyawan.`);
    await load();
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Slip Gaji"
        subtitle="Distribusi slip gaji terlindungi Policy dan scope akses."
        actions={
          hasPermission('finance.payroll.pay') && (
            <button type="button" onClick={distribute} className="px-4 py-2 rounded bg-light-primary text-white text-xs font-semibold">
              Distribusikan Slip Pending
            </button>
          )
        }
      />
      {msg && <div className="p-3 mb-4 rounded bg-light-success-container text-light-success text-sm">{msg}</div>}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-light-surface-container-low text-xs uppercase text-light-on-surface-variant">
            <tr><th className="px-4 py-3">No. Slip</th><th className="px-4 py-3">Karyawan</th><th className="px-4 py-3">Periode</th><th className="px-4 py-3">Take Home Pay</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {slips.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-mono text-xs">{s.slip_number}</td>
                <td className="px-4 py-3 font-medium">{s.employee?.full_name}</td>
                <td className="px-4 py-3 text-xs">{s.period_label}</td>
                <td className="px-4 py-3 tabular-nums font-semibold">{formatIdr(s.net_pay)}</td>
                <td className="px-4 py-3"><StatusBadge status={s.distribution_status} /></td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => setSelected(s)} className="text-xs font-semibold text-light-secondary hover:underline">Pratinjau</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SlideDrawer open={Boolean(selected)} title={selected?.slip_number || ''} subtitle="Pratinjau Slip Gaji" onClose={() => setSelected(null)} footer={
        <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold">Tutup</button>
      }>
        {selected && (
          <div className="space-y-3 text-sm">
            <div><strong>Karyawan:</strong> {selected.employee?.full_name}</div>
            <div><strong>Periode:</strong> {selected.period_label}</div>
            {selected.item && (
              <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant space-y-2">
                <div className="flex justify-between"><span>Gaji Pokok</span><span>{formatIdr(selected.item.base_salary)}</span></div>
                <div className="flex justify-between"><span>Tunjangan & Lembur</span><span>{formatIdr(Number(selected.item.allowances) + Number(selected.item.overtime_pay))}</span></div>
                <div className="flex justify-between text-light-error"><span>Potongan PPh 21 & BPJS</span><span>-{formatIdr(Number(selected.item.tax_pph21) + Number(selected.item.bpjs_deduction))}</span></div>
                <div className="flex justify-between font-bold border-t border-light-outline-variant pt-2"><span>Gaji Bersih</span><span>{formatIdr(selected.net_pay)}</span></div>
              </div>
            )}
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
