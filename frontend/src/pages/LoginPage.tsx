import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';

const SHOW_DEMO_ACCOUNTS = false;

const DEMO_ACCOUNTS = [
  { label: 'Tenant Superadmin', email: 'superadmin@nusantara.co.id', desc: 'Akses penuh PT Nusantara + menu Pengaturan Akses RBAC' },
  { label: 'HR Jakarta & Cikarang', email: 'hr.jakarta@nusantara.co.id', desc: 'Hanya lihat & kelola karyawan Jakarta/Cikarang (terblokir Bandung & pay)' },
  { label: 'HR Bandung', email: 'hr.bandung@nusantara.co.id', desc: 'Hanya lihat karyawan Cabang Bandung' },
  { label: 'Finance Payroll (Kalkulator)', email: 'finance@nusantara.co.id', desc: 'Kelola payroll, tapi terblokir approve run yang dihitung sendiri (SoD)' },
  { label: 'Finance Approver', email: 'finance.approver@nusantara.co.id', desc: 'Dapat menyetujui & memproses pembayaran payroll' },
  { label: 'Platform Superadmin', email: 'platform@workforce360.id', desc: 'Akses penuh & konsolidasi seluruh 17 PT lintas sektor dengan audit log' },
];

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-background flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-sm">
        <div className={`p-8 bg-light-primary-container text-white flex flex-col ${SHOW_DEMO_ACCOUNTS ? 'justify-between' : 'justify-center'} gap-6`}>
          <div>
            <div className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded bg-light-secondary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">hub</span>
              </div>
              <span className="text-lg font-semibold">Workforce 360</span>
            </div>
            <h1 className="text-2xl font-bold mt-6">Enterprise Platform & RBAC Backend</h1>
            <p className="text-sm text-light-inverse-primary mt-2">
              Autentikasi Laravel Sanctum, isolasi multi-tenant, RBAC granular, data scope cabang/departemen, dan Separation of Duties payroll.
            </p>
          </div>

          {SHOW_DEMO_ACCOUNTS && (
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-light-inverse-primary">
                Pilih Akun Demo (password: password123)
              </div>
              <div className="space-y-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword('password123');
                    }}
                    className="w-full text-left p-2.5 rounded border border-white/15 hover:bg-white/10 transition-colors"
                  >
                    <div className="text-xs font-semibold">{acc.label}</div>
                    <div className="text-[11px] text-light-inverse-primary">{acc.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-8 flex flex-col justify-center gap-5">
          <div>
            <h2 className="text-xl font-semibold text-light-on-surface">Masuk ke Workforce 360</h2>
            <p className="text-sm text-light-on-surface-variant mt-1">Gunakan kredensial perusahaan yang terdaftar.</p>
          </div>

          {error && (
            <div className="p-3 rounded bg-light-error-container text-light-error text-sm font-medium">{error}</div>
          )}

          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-light-on-surface mb-1">
              Email Perusahaan
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              placeholder="nama@perusahaan.co.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-light-on-surface mb-1">
              Kata Sandi
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded bg-light-primary text-white text-sm font-semibold hover:bg-light-primary-container disabled:opacity-60"
          >
            {submitting ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}
