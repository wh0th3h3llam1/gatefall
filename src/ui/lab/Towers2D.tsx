'use client';

// Flat stand-in for A's glass towers until <Stage/> lands: one marble per enrolled player
// (capped at 400 per tower; above that one marble = k players), converted players in yellow.
import type { LabSceneData } from '../../contracts/types';

const COLS = 10;
const CAP = 400;

function Tower({ label, n, conv, x, lid }: { label: string; n: number; conv: number; x: number; lid: boolean }) {
  const k = Math.max(1, Math.ceil(n / CAP));
  const marbles = Math.ceil(n / k);
  const yellow = Math.round(conv / k);
  const r = 7;
  const step = 2 * r + 3;
  const width = COLS * step + 12;
  const rows = Math.max(1, Math.ceil(CAP / COLS / 1.6));
  const height = rows * step + 12;
  const base = 40 + height;
  const dots = [];
  for (let i = 0; i < marbles; i++) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const cy = base - 6 - r - row * step;
    if (cy < 40 + r) break;
    dots.push(<circle key={i} cx={x + 6 + r + col * step} cy={cy} r={r} fill={i < yellow ? 'var(--accent)' : 'var(--enamel)'} />);
  }
  return (
    <g>
      {lid ? <rect x={x - 6} y={26} width={width + 12} height={12} fill="var(--brass)" /> : null}
      <rect x={x} y={40} width={width} height={height} fill="none" stroke="var(--glass-tint)" strokeOpacity={0.5} strokeWidth={2} />
      {dots}
      <text x={x + width / 2} y={base + 30} textAnchor="middle" className="lab-tower-label" fill="var(--on-field)">
        {label}
      </text>
      <text x={x + width / 2} y={base + 52} textAnchor="middle" className="lab-tower-sub tnum" fill="var(--on-field-muted)">
        {n} players · {conv} replayed{k > 1 ? ` · 1 marble = ${k} players` : ''}
      </text>
    </g>
  );
}

export function Towers2D({ lab }: { lab: LabSceneData | null }) {
  const w = (COLS * 17 + 12) * 2 + 120;
  return (
    <svg className="lab-towers" viewBox={`0 0 ${w} 560`} role="img" aria-label={lab ? `Scorecard ${lab.control.n} players, ${lab.control.conv} replayed. Near miss ${lab.variant.n} players, ${lab.variant.conv} replayed.` : 'No results yet'}>
      <Tower label="Scorecard" n={lab?.control.n ?? 0} conv={lab?.control.conv ?? 0} x={20} lid={lab?.shipped === 'scorecard'} />
      <Tower label="Near miss" n={lab?.variant.n ?? 0} conv={lab?.variant.conv ?? 0} x={w / 2 + 40} lid={lab?.shipped === 'near_miss'} />
    </svg>
  );
}
