// Seeded by the Lead from 01_SHARED_CONTRACTS.md §6. Owner: Agent D. Never retype these strings elsewhere.

export const FLAG_END_SCREEN = 'end_screen';
export const VALUE_CONTROL = 'scorecard';
export const VARIANT_KEY_NEAR_MISS = 'near_miss';
export const VALUE_NEAR_MISS = 'near_miss';

export const EV_RUN_STARTED = 'run_started';
export const EV_RUN_FINISHED = 'run_finished';
export const EV_REPLAY = 'replay';
export const EV_SHARE = 'share_card';

export const TRAIT_HANDLE = 'handle';
export const TRAIT_DEVICE = 'device';
export const IDENTITY_PREFIX = 'gf_';
export const IDENTITY_STORAGE_KEY = 'gf.identity';

export const HYPOTHESIS =
  "If the end screen replays the marble you lost by the smallest margin, more players start another run, because a near miss reads as 'almost' rather than 'failed'. We expect the share of players who replay at least once to rise.";

// Not a metric event. Sent only by scripts/verify-live.ts in production, so a probe never converts.
export const EV_QA_PROBE = 'qa_probe';

// M7 remote control (project features, all environments). Read with skipAnalytics: never an exposure.
export const FLAG_DEMO_MODE = 'demo_mode'; // standard flag: shows the "Run the demo" button
export const FLAG_SITE_BANNER = 'site_banner'; // remote config string: page-top notice when enabled + non-empty
export const FLAG_DEMO_SPEED = 'demo_speed'; // remote config number: demo-only marble speed, clamped 0.5..3
