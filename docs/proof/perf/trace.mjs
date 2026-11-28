// 10 s Chromium performance trace of a scenario, via CDP on headless Edge (:9333).
//   node trace.mjs <play|story> <outDir> [baseUrl]
import { connect } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const [scenario, outDir, base = 'http://localhost:3102'] = process.argv.slice(2);
const TRACE_MS = 10_000;
const W = 1440, H = 900, DPR = 1.25;
// both use the harness story view: a full-viewport canvas like the real pages (the controls view has a side rail)
const url = `${base}/dev/scene?view=story&tier=high&perf`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const c = await connect();
await c.send('Page.enable');
await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
const loaded = new Promise((r) => c.on('Page.loadEventFired', r));
await c.send('Page.navigate', { url });
await loaded;
for (let i = 0; i < 100; i++) {
  if (await c.evaluate(`document.querySelector('[data-testid=stage]')?.dataset.ready === 'true' && !!window.__gfHarness`)) break;
  await sleep(200);
}
const env = await c.evaluate(`(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');
  return {gpu:g.getParameter(e.UNMASKED_RENDERER_WEBGL), ua:navigator.userAgent, viewport:[innerWidth,innerHeight], dpr:devicePixelRatio,
  canvas:(()=>{const cv=document.querySelector('[data-testid=stage] canvas');return [cv.width,cv.height]})(), visibility:document.visibilityState}})()`);

// scenario setup (before the trace)
if (scenario === 'play') {
  await c.evaluate(`(()=>{const H=__gfHarness; H.set({mode:'play'}); H.game().engine.start();})()`);
} else {
  await c.evaluate(`(()=>{const H=__gfHarness; H.set({lab:H.presets.sim}); window.scrollTo(0,0);})()`);
}
if (process.env.PRE) console.error('PRE', JSON.stringify(await c.evaluate(process.env.PRE)));
await sleep(3000); // settle: shader compile and camera move are not part of the steady-state trace

// in-page collectors
await c.evaluate(`(()=>{
  const P = window.__perf = { raf: [], long: [], calls: [], stations: [] };
  const loop = (t) => { P.raf.push(t); (P.rst=P.rst||[]).push((window.__gfSceneStats ?? window.__gf?.scene)?.station); if (!P.stop) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  P.obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push([+e.startTime.toFixed(1), +e.duration.toFixed(1)]); });
  P.obs.observe({ type: 'longtask' });
  (window.__gfSceneStats ?? window.__gf?.scene)?.resetMax?.();
  P.iv = setInterval(() => { const s = window.__gfSceneStats ?? window.__gf?.scene; if (s) { P.calls.push(s.drawCalls); P.stations.push(s.station); } (P.ys=P.ys||[]).push(Math.round(scrollY)); (P.ps=P.ps||[]).push(+__gfHarness.get().storyProgress.toFixed(3)); }, 250);
})()`);

const categories = [
  '-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame',
  'disabled-by-default-devtools.timeline.stack', 'v8.execute', 'blink.user_timing', 'latencyInfo', 'loading',
  'toplevel', 'disabled-by-default-v8.cpu_profiler',
];
const events = [];
c.on('Tracing.dataCollected', (p) => events.push(...p.value));
const done = new Promise((r) => c.on('Tracing.tracingComplete', r));
await c.send('Tracing.start', { traceConfig: { includedCategories: categories.filter((x) => x !== '-*'), excludedCategories: ['*'] }, transferMode: 'ReportEvents' });
await c.evaluate(`(()=>{window.__perf.t0=performance.now(); performance.mark('gf-trace-start');})()`);
const t0 = Date.now();

if (scenario === 'play') {
  // a player: flip gate A / B alternately every ~420 ms (the harness story view has no key handler; the
  // stub engine's flip is what B's input calls)
  let k = 0;
  while (Date.now() - t0 < TRACE_MS) {
    await c.evaluate(`__gfHarness.game().engine.flip('${k++ % 2 ? 'B' : 'A'}')`);
    await sleep(420);
  }
} else {
  // the story: real wheel events steering the page down to the bottom by 6 s (it holds there briefly), then
  // back to the top by 10 s. Lenis smooths the wheel, ScrollTrigger scrubs the camera.
  const limit = await c.evaluate(`document.documentElement.scrollHeight - innerHeight`);
  for (;;) {
    const dt = Date.now() - t0;
    if (dt >= TRACE_MS) break;
    const target = dt < 6500 ? limit * Math.min(1, dt / 6000) : limit * Math.max(0, 1 - (dt - 6500) / 3200);
    const y = await c.evaluate('scrollY');
    const dy = Math.max(-260, Math.min(260, (target - y) * 0.6));
    const x = 400 + 300 * Math.sin(dt / 700);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: 450 });
    if (Math.abs(dy) > 2) await c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y: 450, deltaX: 0, deltaY: dy });
    await sleep(40);
  }
}
await c.evaluate(`(()=>{window.__perf.t1=performance.now(); performance.mark('gf-trace-end');})()`);
await c.send('Tracing.end');
await done;
const page = await c.evaluate(`(()=>{const P=window.__perf; P.stop=true; clearInterval(P.iv); P.obs.disconnect();
  const inWin=(t)=>t>=P.t0&&t<=P.t1;
  const bySt={}; for(let i=1;i<P.raf.length;i++){ if(!inWin(P.raf[i])) continue; const k=P.rst[i]; (bySt[k]=bySt[k]||[]).push(P.raf[i]-P.raf[i-1]); }
  const stStats=Object.fromEntries(Object.entries(bySt).map(([k,v])=>{v.sort((a,b)=>a-b); return [k,{frames:v.length, p50:+v[Math.floor(v.length*.5)].toFixed(1), p95:+v[Math.min(v.length-1,Math.floor(v.length*.95))].toFixed(1), over33:v.filter(x=>x>33.4).length}]}));
  return {stStats, raf:P.raf.filter(inWin), long:P.long.filter(([t])=>inWin(t)), longAll:P.long, calls:P.calls, stations:[...new Set(P.stations)], callsMax: (window.__gfSceneStats ?? window.__gf?.scene)?.drawCallsMax,
  progressEnd: __gfHarness.get().storyProgress, scrollY, scrollMax: Math.max(...(P.ys||[0])), scrollLimit: document.documentElement.scrollHeight-innerHeight, progressMax: Math.max(...(P.ps||[0]))}})()`);
c.close();

// ---- analysis ----
const raf = page.raf;
const iv = raf.slice(1).map((t, i) => t - raf[i]).sort((a, b) => a - b);
const q = (f) => +iv[Math.min(iv.length - 1, Math.floor(iv.length * f))].toFixed(1);
const durS = (raf[raf.length - 1] - raf[0]) / 1000;
const threads = new Map();
for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threads.set(`${e.pid}:${e.tid}`, e.args.name);
const mainCount = new Map();
for (const e of events) {
  const k = `${e.pid}:${e.tid}`;
  if (threads.get(k) === 'CrRendererMain') mainCount.set(k, (mainCount.get(k) ?? 0) + 1);
}
const mainKey = [...mainCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
const markTs = (n) => events.find((e) => e.name === n)?.ts;
const [w0, w1] = [markTs('gf-trace-start'), markTs('gf-trace-end')];
const tasks = events.filter(
  (e) => `${e.pid}:${e.tid}` === mainKey && e.ph === 'X' && e.name === 'RunTask' && (!w0 || (e.ts >= w0 && e.ts + e.dur <= w1)),
);
const longTasks = tasks.filter((e) => e.dur > 50_000).map((e) => +(e.dur / 1000).toFixed(1));
const busyMs = tasks.reduce((s, e) => s + e.dur, 0) / 1000;
const traceSpanS = w0 && w1 ? (w1 - w0) / 1e6 : (() => { const ts = tasks.map((e) => e.ts); return (Math.max(...ts) - Math.min(...ts)) / 1e6; })();
const dropped = events.filter((e) => e.name === 'DroppedFrame' || e.name === 'Frame.Dropped' ).length;
const calls = page.calls;

const summary = {
  scenario,
  url: url.replace(base, ''),
  recorded: new Date().toISOString(),
  env: { ...env, browser: 'Microsoft Edge 158 headless (new), real GPU via ANGLE D3D11', build: 'next build + next start (production)' },
  durationS: +durS.toFixed(2),
  fps: { mean: +((raf.length - 1) / durS).toFixed(1), frameP50ms: q(0.5), frameP95ms: q(0.95), frameP99ms: q(0.99), frameMaxms: q(1),
    framesOver20ms: iv.filter((x) => x > 20).length, framesOver33ms: iv.filter((x) => x > 33.4).length, frames: iv.length },
  window: { markedS: w0 && w1 ? +((w1 - w0) / 1e6).toFixed(2) : null, note: 'between performance marks gf-trace-start / gf-trace-end' },
  longTasks: { outsideWindow: page.longAll.filter((x) => !page.long.some((y) => y[0] === x[0])), observer: page.long.length, observerList: page.long, traceOver50ms: longTasks.length, traceList: longTasks },
  mainThread: { busyMs: +busyMs.toFixed(0), busyPct: +((busyMs / (traceSpanS * 1000)) * 100).toFixed(1), tasks: tasks.length },
  drawCalls: { min: Math.min(...calls), max: Math.max(page.callsMax ?? 0, ...calls), mean: +(calls.reduce((a, b) => a + b, 0) / calls.length).toFixed(1) },
  stationsSeen: page.stations,
  framesByStation: page.stStats,
  storyProgressEnd: page.progressEnd,
  storyProgressMax: page.progressMax,
  scroll: { max: page.scrollMax, limit: page.scrollLimit },
  traceEvents: events.length,
};
mkdirSync(outDir, { recursive: true });
const name = `trace-${scenario}`;
// committed trace: drop the scheduler-level 'toplevel' / mojo events (over half the size; DevTools' Performance
// panel reads the devtools.timeline ones). The JS sampling profile is kept.
const lean = events.filter((e) => {
  const cats = (e.cat ?? '').split(',');
  return !(cats.includes('toplevel') && !cats.some((x) => x.includes('devtools.timeline')));
});
writeFileSync(join(outDir, `${name}.json.gz`), gzipSync(JSON.stringify({ traceEvents: lean })));
writeFileSync(join(outDir, `${name}.summary.json`), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify({ ...summary, longTasks: { ...summary.longTasks, observerList: undefined } }, null, 1));
