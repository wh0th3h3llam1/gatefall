// Which features have merged, so their specs stop being `test.fixme`. Owner: Agent E.
//
// Each spec gated on a feature calls `test.fixme(!ready('play'), WAITING.play)`. A fixme test is
// reported as skipped, never as passed. When a feature merges, flip it here (one line, one commit)
// or run with GF_READY=play,api,... to try it early. GF_READY=all enables everything.
export type Feature =
  | 'play' // B: /play engine, HUD, end screen, testids, ?speed, ?as passthrough
  | 'flagsmith' // D: client.ts (identify, events, window.__gf.flagsmith)
  | 'api' // C: app/api/** route handlers
  | 'lab' // B: /lab rail, Proof drawer, operator, lever, ShipDialog
  | 'story' // B + A: / sections with data-station / data-ink
  | 'scene'; // A: <Stage/> (data-testid="stage"), window.__gf.scene, poster fallback

const MERGED: Record<Feature, boolean> = {
  play: true, // M1 merge e02a63a
  flagsmith: true, // M1 merge e02a63a
  api: true, // M1 merge e02a63a
  lab: false,
  story: false,
  scene: false,
};

const fromEnv = new Set(
  (process.env.GF_READY ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

export function ready(...features: Feature[]): boolean {
  if (fromEnv.has('all')) return true;
  return features.every((f) => MERGED[f] || fromEnv.has(f));
}

export const WAITING: Record<Feature, string> = {
  play: 'Waiting for Agent B /play (03 T3). Flip MERGED.play in tests/support/features.ts.',
  flagsmith: 'Waiting for Agent D src/flagsmith/client.ts (05 T4).',
  api: 'Waiting for Agent C app/api/** (04).',
  lab: 'Waiting for Agent B /lab (03 T5).',
  story: 'Waiting for Agent B / story sections (03 T4).',
  scene: 'Waiting for Agent A <Stage/> and window.__gf.scene (02).',
};

/** Reason string for a spec gated on several features. */
export function waiting(...features: Feature[]): string {
  return features
    .filter((f) => !ready(f))
    .map((f) => WAITING[f])
    .join(' ');
}

/** Operations that change shared Flagsmith state. Opt-in only, even in development. */
export const ALLOW_SHIP = process.env.GF_QA_ALLOW_SHIP === '1';

/** Why a completing Ship test may not run, or null when it may (dev experiment + opt-in). */
export function shipBlocked(shipTargetsDev: boolean): string | null {
  if (!shipTargetsDev)
    return 'The QA server\'s "real" source is not provably FLAGSMITH_EXPERIMENT_ID_DEV on the dev key; Ship is never sent to sim or production.';
  if (!ALLOW_SHIP)
    return 'Completes the DEVELOPMENT experiment, which every agent uses. Opt in with GF_QA_ALLOW_SHIP=1, then recreate it.';
  return null;
}
