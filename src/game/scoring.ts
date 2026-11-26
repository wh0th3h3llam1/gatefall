// Scoring rules (03_AGENT_FRONTEND.md T1). Pure functions, no state.
import type { BinId, GateId, GateState } from '../contracts/types';

export const POINTS_PER_CORRECT = 10;
export const WRONG_FLASH_S = 0.25;

/** Streak multiplier: ×2 from the 8th correct marble in a row, ×3 from the 16th. */
export function multiplier(streak: number): 1 | 2 | 3 {
  if (streak >= 16) return 3;
  if (streak >= 8) return 2;
  return 1;
}

/** Points for a correct marble that brings the streak to `streak`. */
export function pointsFor(streak: number): number {
  return POINTS_PER_CORRECT * multiplier(streak);
}

/** The gate states a marble of this colour needs. B is irrelevant for yellow. */
export function neededState(color: BinId, gate: GateId): GateState | null {
  if (gate === 'A') return color === 'yellow' ? 'left' : 'right';
  if (color === 'yellow') return null;
  return color === 'white' ? 'left' : 'right';
}

/** Which bin the current gate states route to. */
export function routedBin(a: GateState, b: GateState): BinId {
  if (a === 'left') return 'yellow';
  return b === 'left' ? 'white' : 'red';
}
