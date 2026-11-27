// The ONE seam between the scene and Agent B's modules. Owner: Agent A.
// Every scene file imports B's stores, layout and engine through here, never directly.
// Lead-approved seam swap (M2, applied by Agent B): now points at B's real modules.
//   layout      → '@/game/layout'      (A's names, shapes and numbers; B's engine samples the same curves)
//   game engine → '@/game/store'       (getEngine(): the page's one engine)
//   input       → '@/game/input'       (createFlipper: the 40 ms per-gate debounce)
//   scene store → '@/state/sceneStore' (useSceneStore, contract §4)
// src/scene/_stubs.ts is kept ONLY for SceneHarness (it imports the stub engine and loop directly).
// Nothing else may import it.
import type { GameSnapshot, GateId, NearMiss } from '@/contracts/types';
import { createFlipper } from '@/game/input';
import { getEngine, useGameStore } from '@/game/store';

export {
  MARBLE_R,
  GATE_POS,
  BIN_POS,
  BIN_SIZE,
  HOPPER,
  TRACKS,
  DISC,
  type TrackId,
  type Vec3,
} from '@/game/layout';
export { useSceneStore } from '@/state/sceneStore';
export { useGameStore };

let flipper: ReturnType<typeof createFlipper> | null = null;

/** The live snapshot. Read inside useFrame only. */
export function getSnapshot(): GameSnapshot {
  return getEngine().snapshot;
}

/** Pointer flip from a gate housing (B's input, same per-gate debounce as the keys and buttons). */
export function flipGate(gate: GateId) {
  flipper ??= createFlipper(getEngine());
  flipper(gate, 'pointer');
}

/** Story mode: keep marbles flowing (B's engine.startAttract, idempotent). */
export function startAttract() {
  getEngine().startAttract();
}

/** End screen, near_miss arm: one pass of the trace at `speed`; B's engine holds the last frame after it.
 *  Returns the replay length in engine seconds (ReplayScene times its loops from it). */
export function requestReplay(nm: NearMiss, speed: number): number {
  getEngine().replay(nm, speed, { loops: 1 });
  return nm.trace.toT - nm.trace.fromT;
}

/** B's engine leaves the replay on its next start(); nothing to reset here. */
export function endReplay() {}

/** B's engine already holds the last frame after each pass. */
export function holdReplay() {}

export function isReplayHeld() {
  return getEngine().replayState?.holding ?? false;
}
