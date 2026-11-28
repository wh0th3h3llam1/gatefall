// "What this means" (03_AGENT_FRONTEND.md T5). Never claims beyond what Flagsmith returned.
// p = primary metric chanceToWin = P(near_miss beats control).
import type { LabResults } from '../../contracts/api';

const pct0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const pct1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = new Intl.NumberFormat('en-US');

export const fmtPct0 = (x: number) => pct0.format(x * 100);
export const fmtPct1 = (x: number) => pct1.format(x * 100);
export const fmtInt = (x: number) => int.format(x);

export function primaryOf(r: Omit<LabResults, 'source'> | null | undefined) {
  return r?.results?.metrics.find((m) => m.role === 'primary') ?? null;
}

/** Players per arm: from the primary metric when computed, else from exposures. */
export function armCounts(r: Omit<LabResults, 'source'> | null | undefined): { control: number; near_miss: number } {
  const m = primaryOf(r);
  if (m) {
    const c = m.variants.find((v) => v.key === 'control')?.n ?? 0;
    const v = m.variants.find((x) => x.key === 'near_miss')?.n ?? 0;
    return { control: c, near_miss: v };
  }
  const ex = r?.exposures ?? [];
  return {
    control: ex.find((e) => e.key === 'control')?.count ?? 0,
    near_miss: ex.find((e) => e.key === 'near_miss')?.count ?? 0,
  };
}

/** Lift of control over near_miss, from near_miss's relative lift over control (ratio inverse). */
function invert(l: number): number {
  return 1 / (1 + l) - 1;
}

export function whatThisMeans(r: Omit<LabResults, 'source'> | null | undefined): string {
  const m = primaryOf(r);
  const n = armCounts(r);
  let s: string;
  if (!m || !m.inference) {
    s = `Not enough players yet: ${fmtInt(n.control)} and ${fmtInt(n.near_miss)}. Flagsmith judges once each version has enough players.`;
  } else {
    const { chanceToWin: p, lift, ciLow, ciHigh } = m.inference;
    if (p >= 0.95) {
      s = `Near miss replays ${fmtPct1(lift)}% more often (95% interval ${fmtPct1(ciLow)}% to ${fmtPct1(ciHigh)}%), and Flagsmith gives it a ${fmtPct0(p)}% chance to be better. Ready to ship.`;
    } else if (p <= 0.05) {
      s = `Scorecard replays ${fmtPct1(invert(lift))}% more often (95% interval ${fmtPct1(invert(ciHigh))}% to ${fmtPct1(invert(ciLow))}%), and Flagsmith gives it a ${fmtPct0(1 - p)}% chance to be better. Ready to ship.`;
    } else {
      const leader = p >= 0.5 ? 'Near miss' : 'Scorecard';
      s = `${leader} is ahead with a ${fmtPct0(Math.max(p, 1 - p))}% chance to be better, below the 95% bar. Keep collecting.`;
    }
  }
  const srm = r?.results?.srmPValue;
  if (srm != null && srm < 0.01) s += " Flagsmith flags a sample-ratio mismatch; don't act on this yet.";
  return s;
}
