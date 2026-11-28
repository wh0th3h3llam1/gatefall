// STUB (Agent B, M7). Stands in for Agent D's src/flagsmith/remote.ts and src/flagsmith/demoClient.ts
// until D's branch merges. It implements D's contract exactly (see the Lead's M7 message), and
// nothing imports it except ./demoApi.ts, which the Lead swaps to D's modules at merge.
//
// What is simulated here, and labelled in the UI ("Development environment, simulated players"):
// - the remote flags (demo_mode, site_banner, demo_speed) are local defaults, not Flagsmith values
// - every SDK call in the demo session (identify, trackEvent, getExperimentFlag) is a timed no-op that
//   only reports a DemoCall; nothing is sent to Flagsmith, so production experiment 545 stays clean
// - results() is the one real request: C's /api/lab/results?source=sim (the simulation environment)
//
// Dev-only URL overrides, for the Playwright specs: ?stubDemo=0, ?stubBanner=text, ?stubSpeed=3,
// ?stubArm=near_miss|scorecard. window.__gfStubRemote({...}) changes the flags live.
import type { LabResults } from '../../contracts/api';
import { getResults } from '../api';
import { IS_DEV_ENV } from '../env';

export const IS_DEMO_STUB = true;

// ---------- remote.ts ----------

export type RemoteFlags = { demoMode: boolean; banner: string | null; demoSpeed: number };

export const REMOTE_DEFAULTS: RemoteFlags = Object.freeze({ demoMode: true, banner: null, demoSpeed: 2 });

let flags: RemoteFlags = REMOTE_DEFAULTS;
let readUrl = false;
const subs = new Set<(f: RemoteFlags) => void>();

function setFlags(next: Partial<RemoteFlags>) {
  flags = Object.freeze({ ...flags, ...next });
  subs.forEach((cb) => cb(flags));
}

function fromUrl() {
  if (readUrl || typeof window === 'undefined') return;
  readUrl = true;
  if (!IS_DEV_ENV) return;
  const q = new URLSearchParams(window.location.search);
  const next: Partial<RemoteFlags> = {};
  if (q.get('stubDemo') === '0') next.demoMode = false;
  if (q.get('stubBanner')) next.banner = q.get('stubBanner');
  const sp = Number(q.get('stubSpeed'));
  if (sp > 0) next.demoSpeed = sp;
  if (Object.keys(next).length) flags = Object.freeze({ ...flags, ...next });
  (window as unknown as { __gfStubRemote?: (f: Partial<RemoteFlags>) => void }).__gfStubRemote = setFlags;
}

export function getRemoteFlags(): RemoteFlags {
  fromUrl();
  return flags;
}

export function subscribeRemoteFlags(cb: (f: RemoteFlags) => void): () => void {
  fromUrl();
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
}

// ---------- demoClient.ts ----------

export type DemoCall = { id: number; kind: 'sdk' | 'admin'; call: string; result: string; ok: boolean; ms: number; at: string };
export type LabResultsResponse = LabResults;

export const DEMO_AVAILABLE: boolean = IS_DEV_ENV;

let callId = 0;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function createDemoSession(onCall: (c: DemoCall) => void) {
  const identity = `gf_demo_${Math.random().toString(16).slice(2, 10)}`;
  const latency = () => 60 + Math.round(Math.random() * 140);
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  async function call<T>(kind: DemoCall['kind'], name: string, run: () => Promise<{ value: T; result: string; ok?: boolean }>): Promise<T> {
    const t0 = performance.now();
    const out = await run();
    onCall({
      id: ++callId,
      kind,
      call: name,
      result: out.result,
      ok: out.ok ?? true,
      ms: Math.round(performance.now() - t0),
      at: new Date().toISOString(),
    });
    return out.value;
  }
  const sdk = (name: string, result: string) =>
    call('sdk', name, async () => {
      await wait(latency());
      return { value: undefined, result };
    });

  return {
    identity,
    start: () => sdk(`identify("${identity}")`, '200 · end_screen and 3 more flags'),
    runStarted: () => sdk('trackEvent("run_started")', 'queued'),
    runFinished: (score: number) => sdk(`trackEvent("run_finished", { score: ${score} })`, 'queued'),
    exposeEndScreen: () =>
      call('sdk', 'getExperimentFlag("end_screen")', async () => {
        await wait(latency());
        const forced = IS_DEV_ENV ? new URLSearchParams(window.location.search).get('stubArm') : null;
        const value: 'scorecard' | 'near_miss' =
          forced === 'near_miss' || forced === 'scorecard' ? forced : hash(identity) % 2 ? 'near_miss' : 'scorecard';
        return { value, result: `"${value}" · $flag_exposure queued` };
      }),
    replay: () => sdk('trackEvent("replay")', 'queued, flushed'),
    results: () =>
      call('admin', 'GET experiments/{id}/results/', async () => {
        try {
          const r = await getResults('sim');
          return { value: r as LabResultsResponse | null, result: r.results ? `200 · ${r.results.metrics.length} metrics` : '200 · not computed yet' };
        } catch {
          return { value: null, result: 'failed', ok: false };
        }
      }),
  };
}
