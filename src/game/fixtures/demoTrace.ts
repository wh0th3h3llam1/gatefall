// Canned end-screen numbers and near miss for the story page's preview card ("The test").
// Sample data, labelled as an example where it is shown.
import type { NearMiss, RunResult } from '../../contracts/types';

export const DEMO_NEAR_MISS: NearMiss = {
  kind: 'late',
  marbleId: 23,
  gate: 'B',
  marginMs: 140,
  caption: 'Late by 0.14 s at gate B',
  trace: { fromT: 18.2, toT: 22.5 },
};

export const DEMO_RESULT: Pick<RunResult, 'score' | 'correct' | 'lost' | 'bestStreak' | 'nearMiss'> = {
  score: 280,
  correct: 28,
  lost: 4,
  bestStreak: 11,
  nearMiss: DEMO_NEAR_MISS,
};
