interface SeriesPoint {
  label: string;
  actual?: number | null;
  forecast?: number | null;
  low?: number | null;
  high?: number | null;
}

export function ForecastSvgChart({
  title,
  series,
  unit = '',
  divisor = 1,
}: {
  title: string;
  series: SeriesPoint[];
  unit?: string;
  divisor?: number;
}) {
  if (!series || series.length === 0) {
    return null;
  }

  const W = 680;
  const H = 220;
  const PAD = 34;

  const vals = series.flatMap((p) =>
    [p.actual, p.forecast, p.low, p.high].filter((v): v is number => typeof v === 'number')
  );
  const minV = Math.min(...vals) * 0.92;
  const maxV = Math.max(...vals) * 1.06 || 1;
  const xAt = (i: number) => PAD + (i / Math.max(series.length - 1, 1)) * (W - PAD * 2);
  const yAt = (v: number) => H - PAD - ((v - minV) / Math.max(maxV - minV, 1e-6)) * (H - PAD * 2);

  const actualPts = series
    .map((p, i) => (typeof p.actual === 'number' ? `${xAt(i)},${yAt(p.actual)}` : null))
    .filter(Boolean)
    .join(' ');

  const lastActualIdx = series.reduce((acc, p, idx) => (typeof p.actual === 'number' ? idx : acc), -1);
  const forecastPts = series
    .map((p, i) => {
      if (typeof p.forecast === 'number') return `${xAt(i)},${yAt(p.forecast)}`;
      if (i === lastActualIdx && typeof p.actual === 'number') return `${xAt(i)},${yAt(p.actual)}`;
      return null;
    })
    .filter(Boolean)
    .join(' ');

  const ciPoints = series
    .map((p, i) => (typeof p.high === 'number' && typeof p.low === 'number' ? { i, low: p.low, high: p.high } : null))
    .filter((x): x is { i: number; low: number; high: number } => x !== null);

  const ciPolygon = ciPoints.length
    ? [
        ...ciPoints.map((c) => `${xAt(c.i)},${yAt(c.high)}`),
        ...ciPoints.slice().reverse().map((c) => `${xAt(c.i)},${yAt(c.low)}`),
      ].join(' ')
    : '';

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <div className="flex items-center gap-4 text-xs text-light-on-surface-variant">
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-light-primary inline-block" />Aktual</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 border-t-2 border-dashed border-light-secondary inline-block" />Prediksi</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 overflow-visible">
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="#C3C6CE" strokeWidth="1" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} stroke="#C3C6CE" strokeWidth="1" />

        {ciPolygon && <polygon points={ciPolygon} fill="#DCE9FF" opacity="0.65" />}
        {actualPts && <polyline fill="none" stroke="#001428" strokeWidth="2.5" points={actualPts} />}
        {forecastPts && <polyline fill="none" stroke="#1D4ED8" strokeWidth="2.5" strokeDasharray="6 4" points={forecastPts} />}

        {series.map((p, i) => {
          const val = p.actual ?? p.forecast;
          const isForecast = p.actual == null;
          return (
            <g key={p.label}>
              {typeof val === 'number' && (
                <circle cx={xAt(i)} cy={yAt(val)} r="3.5" fill={isForecast ? '#1D4ED8' : '#001428'} />
              )}
              <text x={xAt(i)} y={H - 12} textAnchor="middle" fontSize="10" fill="#43474D">
                {p.label}
              </text>
            </g>
          );
        })}

        <text x={PAD - 4} y={PAD + 4} textAnchor="end" fontSize="10" fill="#43474D">
          {(maxV / divisor).toFixed(1)}{unit}
        </text>
        <text x={PAD - 4} y={H - PAD} textAnchor="end" fontSize="10" fill="#43474D">
          {(minV / divisor).toFixed(1)}{unit}
        </text>
      </svg>
    </div>
  );
}

import { useState } from 'react';

export interface ScatterPoint {
  employee_id: number;
  full_name: string;
  branch_name?: string;
  cluster_id: number;
  kpi_score: number;
  overtime_hours_month: number;
}

export interface ClusterMeta {
  cluster_id: number;
  label: string;
  count: number;
  avg_kpi: number;
  avg_overtime_hours: number;
}

export const CLUSTER_PALETTE = ['#1D4ED8', '#B91C1C', '#006D30', '#9B4500', '#006780', '#6D28D9'];

export function ClusterScatterSvg({
  points,
  clusters = [],
}: {
  points: ScatterPoint[];
  clusters?: ClusterMeta[];
}) {
  const [selected, setSelected] = useState<ScatterPoint | null>(null);
  const W = 720;
  const H = 310;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 26;
  const PAD_B = 46;

  const maxOt = Math.max(...points.map((p) => p.overtime_hours_month), 8);
  const avgOt = points.length
    ? points.reduce((s, p) => s + p.overtime_hours_month, 0) / points.length
    : maxOt / 2;
  const otThreshold = Math.max(2, Math.min(maxOt * 0.75, Math.round(avgOt * 10) / 10));

  const xAt = (kpi: number) => PAD_L + ((Math.min(Math.max(kpi, 60), 100) - 60) / 40) * (W - PAD_L - PAD_R);
  const yAt = (ot: number) => H - PAD_B - (ot / maxOt) * (H - PAD_T - PAD_B);

  const x85 = xAt(85);
  const yMid = yAt(otThreshold);
  const clusterNameMap = new Map(clusters.map((c) => [c.cluster_id, c.label]));

  // Subtle deterministic spread so employees sharing branch KPI score remain clickable individually
  const dotCoords = (pt: ScatterPoint, idx: number) => {
    const jitterX = ((idx % 7) - 3) * 0.32;
    const jitterY = (((idx * 3) % 5) - 2) * (maxOt * 0.008);
    return {
      cx: xAt(Math.min(99.5, Math.max(60.5, pt.kpi_score + jitterX))),
      cy: Math.min(H - PAD_B - 4, Math.max(PAD_T + 4, yAt(Math.max(0, pt.overtime_hours_month + jitterY)))),
    };
  };

  const zoneHint = (pt: ScatterPoint) => {
    const highKpi = pt.kpi_score >= 85;
    const highOt = pt.overtime_hours_month >= otThreshold;
    if (highKpi && !highOt) return 'Zona Sehat & Seimbang: kinerja memenuhi target dengan lembur wajar.';
    if (highKpi && highOt) return 'Produktif tapi Rawan Lelah: kinerja bagus, namun jam lembur tinggi — pantau kelelahan.';
    if (!highKpi && highOt) return 'Prioritas Rotasi Shift: lembur tinggi & KPI unit < 85 — segera evaluasi distribusi jadwal.';
    return 'Perlu Pendampingan KPI: lembur rendah namun kinerja unit masih di bawah target 85.';
  };

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-light-on-surface">Peta Sebaran Klaster: Skor Kinerja vs Jam Lembur Bulanan</h2>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Sumbu kanan makin tinggi skor KPI cabang; sumbu atas makin banyak jam lembur. Arahkan kursor atau klik titik untuk melihat detail karyawan.
          </p>
        </div>
        {clusters.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {clusters.map((c) => (
              <span key={c.cluster_id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant text-xs font-medium">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: CLUSTER_PALETTE[c.cluster_id % CLUSTER_PALETTE.length] }} />
                {c.label} ({c.count})
              </span>
            ))}
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-72 overflow-visible select-none">
        {/* 4 Quadrant Zones */}
        <rect x={PAD_L} y={PAD_T} width={x85 - PAD_L} height={yMid - PAD_T} fill="#FEE2E2" opacity="0.45" />
        <rect x={x85} y={PAD_T} width={W - PAD_R - x85} height={yMid - PAD_T} fill="#FEF3C7" opacity="0.45" />
        <rect x={PAD_L} y={yMid} width={x85 - PAD_L} height={H - PAD_B - yMid} fill="#E0F2FE" opacity="0.45" />
        <rect x={x85} y={yMid} width={W - PAD_R - x85} height={H - PAD_B - yMid} fill="#DCFCE7" opacity="0.45" />

        {/* Quadrant Labels */}
        <text x={PAD_L + 8} y={PAD_T + 14} fontSize="10" fontWeight="600" fill="#991B1B">Prioritas Rotasi Shift (KPI &lt; 85, Lembur Tinggi)</text>
        <text x={W - PAD_R - 8} y={PAD_T + 14} textAnchor="end" fontSize="10" fontWeight="600" fill="#92400E">Produktif Rawan Lelah (KPI ≥ 85, Lembur Tinggi)</text>
        <text x={PAD_L + 8} y={H - PAD_B - 8} fontSize="10" fontWeight="600" fill="#075985">Perlu Pendampingan KPI (KPI &lt; 85, Lembur Rendah)</text>
        <text x={W - PAD_R - 8} y={H - PAD_B - 8} textAnchor="end" fontSize="10" fontWeight="600" fill="#166534">Zona Sehat &amp; Seimbang (KPI ≥ 85, Lembur Wajar)</text>

        {/* Axes & Thresholds */}
        <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke="#94A3B8" strokeWidth="1.2" />
        <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke="#94A3B8" strokeWidth="1.2" />
        <line x1={x85} y1={PAD_T} x2={x85} y2={H - PAD_B} stroke="#475569" strokeDasharray="4 4" />
        <line x1={PAD_L} y1={yMid} x2={W - PAD_R} y2={yMid} stroke="#475569" strokeDasharray="4 4" />

        {/* X Axis Ticks */}
        {[60, 70, 80, 85, 90, 100].map((v) => (
          <g key={v}>
            <line x1={xAt(v)} y1={H - PAD_B} x2={xAt(v)} y2={H - PAD_B + 4} stroke="#64748B" />
            <text x={xAt(v)} y={H - PAD_B + 16} textAnchor="middle" fontSize="10" fontWeight={v === 85 ? '700' : '400'} fill="#334155">
              {v}{v === 85 ? ' (Target)' : ''}
            </text>
          </g>
        ))}

        {/* Y Axis Ticks */}
        {[0, Math.round(otThreshold * 10) / 10, Math.round(maxOt * 10) / 10].map((v, i) => (
          <text key={i} x={PAD_L - 6} y={yAt(v) + 3} textAnchor="end" fontSize="10" fill="#334155">
            {v}j
          </text>
        ))}

        {/* Scatter Dots */}
        {points.slice(0, 350).map((pt, idx) => {
          const { cx, cy } = dotCoords(pt, idx);
          const isSel = selected?.employee_id === pt.employee_id;
          return (
            <circle
              key={pt.employee_id}
              cx={cx}
              cy={cy}
              r={isSel ? 7 : 4.5}
              fill={CLUSTER_PALETTE[pt.cluster_id % CLUSTER_PALETTE.length]}
              stroke={isSel ? '#0B1C30' : '#FFFFFF'}
              strokeWidth={isSel ? 2 : 1}
              opacity={isSel ? 1 : 0.82}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setSelected(pt)}
              onClick={() => setSelected(pt)}
            >
              <title>{`${pt.full_name} (${pt.branch_name || '-'}) · KPI ${pt.kpi_score} · Lembur ${pt.overtime_hours_month} jam/bln`}</title>
            </circle>
          );
        })}

        <text x={(PAD_L + W - PAD_R) / 2} y={H - 8} textAnchor="middle" fontSize="11" fontWeight="600" fill="#334155">
          Skor Kinerja Unit / KPI (60 – 100) → makin ke kanan makin baik
        </text>
        <text x={14} y={(PAD_T + H - PAD_B) / 2} textAnchor="middle" fontSize="11" fontWeight="600" fill="#334155" transform={`rotate(-90 14 ${(PAD_T + H - PAD_B) / 2})`}>
          Lembur Bulanan (jam) ↑
        </text>
      </svg>

      {/* Selected Employee Inspector Bar */}
      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs flex flex-wrap items-center justify-between gap-2">
        {selected ? (
          <>
            <div>
              <strong className="text-light-on-surface">{selected.full_name}</strong>{' '}
              <span className="text-light-on-surface-variant">({selected.branch_name || '-'})</span> ·{' '}
              <span className="font-semibold">{clusterNameMap.get(selected.cluster_id) || `Klaster ${selected.cluster_id + 1}`}</span> ·{' '}
              KPI <strong className="font-mono">{selected.kpi_score}</strong> · Lembur <strong className="font-mono">{selected.overtime_hours_month} jam/bln</strong>
            </div>
            <div className="text-light-secondary font-medium">{zoneHint(selected)}</div>
          </>
        ) : (
          <span className="text-light-on-surface-variant">
            Menampilkan {Math.min(points.length, 350)} dari {points.length} titik karyawan. Arahkan kursor atau klik salah satu titik warna untuk membaca detail &amp; rekomendasinya.
          </span>
        )}
      </div>
    </div>
  );
}

export function MetadataBanner({ metadata }: { metadata?: Record<string, any> }) {
  if (!metadata) return null;
  return (
    <div className="mt-6 p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface-variant space-y-1">
      <div>
        <strong>Model:</strong> <span className="font-mono">{metadata.model_key} v{metadata.model_version}</span> ({metadata.algorithm}) · <strong>Dataset:</strong> <span className="font-mono">{metadata.dataset_reference}</span> · <strong>Job:</strong> <span className="font-mono">{metadata.job_id}</span>
      </div>
      {metadata.limitations && <div><strong>Batasan & Human Oversight:</strong> {metadata.limitations}</div>}
    </div>
  );
}
