// The ONE seam between the scene and Agent B's modules. Owner: Agent A.
// Every scene file imports B's stores, layout and engine through here, never directly.
// AT MERGE (Lead): replace the `./_stubs` imports with B's modules and adapt the four functions below
// to B's real names, then delete src/scene/_stubs.ts.
//   layout     → '@/game/layout'      (MARBLE_R, GATE_POS, BIN_POS, BIN_SIZE, HOPPER, TRACKS, DISC)
//   game store → '@/game/store'       (useGameStore: { engine, snapshot })
//   input      → '@/game/input'       (flip(gate, source))
//   scene store→ '@/state/sceneStore' (useSceneStore, contract §4)
import type { GameSnapshot, GateId, NearMiss } from '@/contracts/types';
import { useGameStore, flip as stubFlip } from './_stubs';

export {
  MARBLE_R,
  GATE_POS,
  BIN_POS,
  BIN_SIZE,
  HOPPER,
  TRACKS,
  DISC,
  useSceneStore,
  useGameStore,
  type TrackId,
  type Vec3,
} from './_stubs';

/** The live snapshot. Read inside useFrame only. */
export function getSnapshot(): GameSnapshot {
  return useGameStore.getState().snapshot;
}

/** Pointer flip from a gate housing (B's input.flip). */
export function flipGate(gate: GateId) {
  stubFlip(gate, 'pointer');
}

/** Story mode: keep marbles flowing (B's engine.startAttract). */
export function startAttract() {
  useGameStore.getState().engine.startAttract();
}

/** End screen, near_miss arm (B's engine.replay). Returns the replay length in engine seconds. */
export function requestReplay(nm: NearMiss, speed: number): number {
  const { engine } = useGameStore.getState();
  useGameStore.setState({ speed });
  return engine.replay(nm.trace, nm.gate);
}

/** Back to normal speed after a replay. */
export function endReplay() {
  useGameStore.setState({ speed: 1 });
}

/** After the last loop: freeze on the final frame. */
export function holdReplay() {
  useGameStore.setState({ speed: 0 });
}

export function isReplayHeld() {
  return useGameStore.getState().speed === 0;
}
