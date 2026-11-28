// Camera stations — keys are contract; Agent A tunes the numbers.
import type { Station } from './types';

type Vec3 = readonly [number, number, number];

export const STATIONS: Record<Station, { pos: Vec3; target: Vec3 }> = {
  hopper: { pos: [3.2, 4.6, 7.5], target: [0, 3.2, 0] },
  gate: { pos: [1.6, 2.6, 4.2], target: [0, 2.2, 0] },
  split: { pos: [-2.4, 1.8, 5.0], target: [0.6, 1.0, 0] },
  towers: { pos: [0, 2.4, 9.0], target: [0, 1.4, -3.0] },
  lever: { pos: [4.4, 1.6, 4.0], target: [2.2, 1.0, -2.6] },
};

export const STORY_ORDER: readonly Station[] = ['hopper', 'gate', 'split', 'towers', 'lever'];
export const SLIDER_STATIONS: readonly Station[] = ['hopper', 'gate', 'split', 'lever'];
export const STAGE_STATIONS: readonly Station[] = ['gate', 'split', 'towers', 'lever'];
