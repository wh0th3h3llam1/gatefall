// Shared domain types — owned by the Lead. Change only via 01_SHARED_CONTRACTS.md.
// Contract version 1.1

export type EnvLabel = 'production' | 'simulation' | 'development';
export type DataSource = 'real' | 'sim';
export type EndScreenVariant = 'scorecard' | 'near_miss';

export type GateId = 'A' | 'B';
export type BinId = 'yellow' | 'white' | 'red';
export type GateState = 'left' | 'right';
export const BIN_INDEX: Record<BinId, number> = { yellow: 0, white: 1, red: 2 };
export const BINS: readonly BinId[] = ['yellow', 'white', 'red'] as const;

export type GamePhase = 'idle' | 'countdown' | 'running' | 'ended';

export interface MarbleRec {
  id: number;
  color: BinId;
  spawnT: number;
  crossedA?: { t: number; state: GateState };
  crossedB?: { t: number; state: GateState };
  bin?: BinId;
  binT?: number;
  correct?: boolean;
}

export interface GateFlip {
  gate: GateId;
  t: number;
  to: GateState;
}

export interface NearMiss {
  kind: 'late' | 'early' | 'closest_save' | 'wrong_way';
  marbleId: number;
  gate: GateId;
  marginMs: number;
  caption: string;
  trace: { fromT: number; toT: number };
}

export interface RunResult {
  runIndex: number;
  score: number;
  correct: number;
  lost: number;
  bestStreak: number;
  durationS: 45;
  nearMiss: NearMiss | null;
}

export const MAX_MARBLES = 64;
export const RUN_SECONDS = 45 as const;

export interface GameSnapshot {
  t: number;
  phase: GamePhase;
  gates: Record<GateId, GateState>;
  gateAnim: Record<GateId, number>;
  count: number;
  pos: Float32Array; // xyz * MAX_MARBLES
  color: Uint8Array; // BIN_INDEX per marble
  flash: Partial<Record<BinId, number>>;
  score: number;
  streak: number;
  timeLeft: number;
}

export type SceneMode = 'story' | 'play' | 'endscreen' | 'lab';
export type Station = 'hopper' | 'gate' | 'split' | 'towers' | 'lever';
export type ShipState = 'idle' | 'confirming' | 'shipping' | 'shipped' | 'error';

export interface LabSceneData {
  source: DataSource;
  control: { n: number; conv: number };
  variant: { n: number; conv: number };
  chanceToWin: { control: number; near_miss: number } | null;
  winner: EndScreenVariant | null;
  shipped: EndScreenVariant | null;
}

export interface SceneState {
  mode: SceneMode;
  station: Station;
  storyProgress: number; // A writes
  attract: boolean;
  lab: LabSceneData | null;
  ship: ShipState;
  quality: 'high' | 'low'; // A writes
  reducedMotion: boolean; // A writes
  replay: NearMiss | null;
  leverProgress: number;
}
