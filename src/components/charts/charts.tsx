'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/format';

/** Minimal responsive area/line chart for percentage trends (0–100). */
export function TrendChart({ points, height = 180, emptyLabel, valueSuffix = '%' }: {
  points: Array<{ label: string; value: number | null; sub?: string }>;
  height?: number;
  emptyLabel: string;
  valueSuffix?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = height;
  const pad = { t: 12, r: 8, b: 22, l: 32 };
  const valid = points.filter((p) => p.value !== null);
  const geo = useMemo(() => {
    const n = points.length;
    const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
    const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
    let d = '';
    let area = '';
    let started = false;
    let firstX = 0;
    let lastX = 0;
    points.forEach((p, i) => {
      if (p.value === null) return;
      const cmd = started ? 'L' : 'M';
      if (!started) firstX = x(i);
      d += `${cmd}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
      lastX = x(i);
      started = true;
    });
    if (started) area = `${d} L${lastX.toFixed(1)},${H - pad.b} L${firstX.toFixed(1)},${H - pad.b} Z`;
    return { x, y, d, area };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, H]);

  if (!valid.length) {
    return <div className="flex items-center justify-center text-[13px] text-ink-subtle" style={{ height }}>{emptyLabel}</div>;
  }
  const step = Math.max(1, Math.ceil(points.length / 7));
  return (
    <div className="relative" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none" role="img">
        <defs>
          <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--primary))" stopOpacity="0.16" />
            <stop offset="100%" stopColor="rgb(var(--primary))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={geo.y(v)} y2={geo.y(v)} stroke="rgb(var(--line))" strokeDasharray={v === 0 ? '' : '2 4'} vectorEffect="non-scaling-stroke" />
            <text x={pad.l - 6} y={geo.y(v) + 3} textAnchor="end" className="fill-ink-subtle" style={{ fontSize: 10 }}>{v}</text>
          </g>
        ))}
        <path d={geo.area} fill="url(#trendFill)" />
        <path d={geo.d} fill="none" stroke="rgb(var(--primary))" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {points.map((p, i) => (
          <g key={i}>
            {i % step === 0 && (
              <text x={geo.x(i)} y={H - 6} textAnchor="middle" className="fill-ink-subtle" style={{ fontSize: 10 }}>{p.label}</text>
            )}
            {p.value !== null && (
              <circle cx={geo.x(i)} cy={geo.y(p.value)} r={hover === i ? 4.5 : 2.5} fill="rgb(var(--surface))" stroke="rgb(var(--primary))" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            )}
            <rect
              x={geo.x(i) - (W / Math.max(points.length, 1)) / 2}
              y={0}
              width={W / Math.max(points.length, 1)}
              height={H}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        ))}
      </svg>
      {hover !== null && points[hover]?.value !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-pop"
          style={{ left: `${(geo.x(hover) / W) * 100}%` }}
        >
          <p className="num font-semibold text-ink">{points[hover].value}{valueSuffix}</p>
          <p className="text-ink-subtle">{points[hover].sub || points[hover].label}</p>
        </div>
      )}
    </div>
  );
}

/** Horizontal bars, good for comparing attendance by subject. */
export function BarList({ items, emptyLabel, threshold }: {
  items: Array<{ label: string; sub?: string; value: number; meta?: string }>;
  emptyLabel: string;
  threshold?: number;
}) {
  if (!items.length) return <p className="py-8 text-center text-[13px] text-ink-subtle">{emptyLabel}</p>;
  return (
    <ul className="space-y-3.5">
      {items.map((it, i) => {
        const low = threshold !== undefined && it.value < threshold;
        return (
          <li key={i}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate font-medium text-ink">
                {it.label}
                {it.sub && <span className="ms-2 font-normal text-ink-subtle">{it.sub}</span>}
              </span>
              <span className={cn('num shrink-0 font-semibold', low ? 'text-danger' : 'text-ink')}>
                {it.value}%{it.meta && <span className="ms-2 font-normal text-ink-subtle">{it.meta}</span>}
              </span>
            </div>
            <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className={cn('h-full rounded-full transition-[width] duration-300', low ? 'bg-danger' : 'bg-primary')} style={{ width: `${Math.min(100, it.value)}%` }} />
              {threshold !== undefined && <div className="absolute inset-y-0 w-px bg-ink/40" style={{ insetInlineStart: `${threshold}%` }} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Ring({ value, size = 120, stroke = 10, label, tone = 'primary' }: { value: number; size?: number; stroke?: number; label?: string; tone?: 'primary' | 'danger' | 'success' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = tone === 'danger' ? 'rgb(var(--danger))' : tone === 'success' ? 'rgb(var(--success))' : 'rgb(var(--primary))';
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--surface-2))" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} style={{ transition: 'stroke-dashoffset 300ms ease' }} />
      </svg>
      <div className="absolute text-center">
        <p className="num text-[22px] font-semibold leading-none text-ink">{value}%</p>
        {label && <p className="mt-1 text-[11px] text-ink-subtle">{label}</p>}
      </div>
    </div>
  );
}
