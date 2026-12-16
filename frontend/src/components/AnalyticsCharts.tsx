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

export function ClusterScatterSvg({
  points,
}: {
  points: { employee_id: number; full_name: string; cluster_id: number; kpi_score: number; overtime_hours_month: number }[];
}) {
  const W = 640;
  const H = 220;
  const PAD = 38;
  const palette = ['#1D4ED8', '#B91C1C', '#006D30', '#9B4500', '#006780'];

  const maxOt = Math.max(...points.map((p) => p.overtime_hours_month), 5);
  const xAt = (kpi: number) => PAD + ((Math.min(Math.max(kpi, 60), 100) - 60) / 40) * (W - PAD * 2);
  const yAt = (ot: number) => H - PAD - (ot / maxOt) * (H - PAD * 2);

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5">
      <h2 className="text-sm font-semibold mb-3">Peta Sebaran Klaster: Skor Kinerja vs Jam Lembur Bulanan</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 overflow-visible">
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="#C3C6CE" strokeWidth="1" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} stroke="#C3C6CE" strokeWidth="1" />
        <line x1={xAt(85)} y1={PAD} x2={xAt(85)} y2={H - PAD} stroke="#C3C6CE" strokeDasharray="4 4" />

        {points.map((pt) => (
          <g key={pt.employee_id}>
            <circle cx={xAt(pt.kpi_score)} cy={yAt(pt.overtime_hours_month)} r="6" fill={palette[pt.cluster_id % palette.length]} opacity="0.85" />
            <text x={xAt(pt.kpi_score) + 8} y={yAt(pt.overtime_hours_month) + 3} fontSize="10" fill="#0B1C30">
              {pt.full_name.split(' ')[0]}
            </text>
          </g>
        ))}

        <text x={W / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#43474D">Skor KPI Unit (60 – 100)</text>
        <text x={12} y={H / 2} textAnchor="middle" fontSize="10" fill="#43474D" transform={`rotate(-90 12 ${H / 2})`}>Lembur (jam/bln)</text>
      </svg>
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
