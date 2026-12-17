import { useId } from 'react';
import { dayOfYear } from '../lib/utils';

export function ScoreChart({
  points,
  height = 180,
}: {
  points: { id: string; pct: number; date: string }[];
  height?: number;
}) {
  const gradientId = `chart-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const width = 620;
  const padX = 34;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const n = points.length;
  const coords = points.map((p, i) => {
    const x = n === 1 ? width / 2 : padX + (i / (n - 1)) * plotW;
    const y = padY + (1 - p.pct / 100) * plotH;
    return { ...p, x, y };
  });
  const line = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const area = `M ${coords[0]?.x ?? padX},${padY + plotH} L ${line.replace(/ /g, ' L ')} L ${coords[coords.length - 1]?.x ?? width - padX},${padY + plotH} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', maxHeight: height + 20 }}
      role="img"
      aria-label="Score trend across recent sessions"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 25, 50, 75, 100].map((v) => {
        const y = padY + (1 - v / 100) * plotH;
        return (
          <g key={v}>
            <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="rgba(12,74,110,.08)" strokeDasharray={v === 0 ? '0' : '4 6'} />
            <text x={padX - 9} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#7b97ab">
              {v}
            </text>
          </g>
        );
      })}
      {coords.length > 1 && <path d={area} fill={`url(#${gradientId})`} />}
      {coords.length > 1 && (
        <polyline points={line} fill="none" stroke="#0ea5e9" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {coords.map((c) => (
        <g key={c.id}>
          <circle cx={c.x} cy={c.y} r="5.5" fill="#fff" stroke="#0ea5e9" strokeWidth="2.4" />
          <title>{`${c.pct}% · ${new Date(c.date).toLocaleDateString()}`}</title>
        </g>
      ))}
    </svg>
  );
}

export function ActivityBars({
  days,
  height = 120,
}: {
  days: { key: string; label: string; answered: number; correct: number }[];
  height?: number;
}) {
  const max = Math.max(1, ...days.map((d) => d.answered));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height, paddingTop: 8 }}>
      {days.map((d) => {
        const h = Math.max(3, (d.answered / max) * (height - 34));
        return (
          <div key={d.key} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#55738a' }}>{d.answered || ''}</span>
            <div
              title={`${d.answered} answered · ${d.correct} correct`}
              style={{
                width: '100%',
                maxWidth: 30,
                height: h,
                borderRadius: 7,
                background: d.answered ? 'linear-gradient(180deg, #38bdf8, #0284c7)' : '#e7f2fa',
                transition: 'height .4s ease',
              }}
            />
            <span style={{ fontSize: 9.5, color: '#7b97ab', fontWeight: 600 }}>{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Heatmap({ weeks }: { weeks: { key: string; answered: number; label: string }[][] }) {
  const level = (n: number) => (n === 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4);
  return (
    <div>
      <div className="heatmap" role="img" aria-label="Daily study activity over the last weeks">
        {weeks.map((col) => (
          <div className="heat-col" key={col[0]?.key ?? Math.random()}>
            {col.map((d) => (
              <div
                key={d.key}
                className="heat-cell"
                data-level={level(d.answered)}
                title={`${d.label}: ${d.answered} question${d.answered === 1 ? '' : 's'}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="heat-legend">
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <div key={l} className="heat-cell" data-level={l} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

export function verseSeed(date: Date): number {
  return dayOfYear(date);
}
