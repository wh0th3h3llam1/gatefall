// Who drives the story camera. Owner: Agent A.
// While a pinStages() section is active, the camera follows sceneStore.station and useScrollStory pauses its
// storyProgress writes, so the scroll scrub and the stage changes never fight over the camera.
// Read by src/scene/cameraRig.ts (isStageLocked) and src/motion/scrollStory.ts (onStageUnlock).

let locks = 0;
const unlockListeners = new Set<() => void>();

export function isStageLocked() {
  return locks > 0;
}

/** Take the lock; returns the release (idempotent). */
export function lockStages(): () => void {
  locks++;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    locks = Math.max(0, locks - 1);
    if (locks === 0) unlockListeners.forEach((fn) => fn());
  };
}

/** Called when the last lock is released (useScrollStory re-syncs storyProgress). */
export function onStageUnlock(fn: () => void): () => void {
  unlockListeners.add(fn);
  return () => unlockListeners.delete(fn);
}
