// Engine tests: spawn determinism, scoring, replay determinism. See nearMiss.test.ts for the resolve hook.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(specifier + '.ts', context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

const { createEngine, resimulate, spawnInterval, speedMul, COUNTDOWN_S, STEP } = await import('../engine');
const { multiplier, pointsFor, neededState, routedBin } = await import('../scoring');
const { mulberry32 } = await import('../prng');

type Eng = ReturnType<typeof createEngine>;

/** Plays a run: a perfect auto-player at the given accuracy, ticking at 60 fps. */
function playRun(seed: number, opts: { flipAt?: (e: Eng) => void } = {}) {
  const e = createEngine(seed);
  e.start({ runIndex: 1 });
  let guard = 0;
  while (e.phase !== 'ended' && guard++ < 10000) {
    opts.flipAt?.(e);
    e.tick(1 / 60);
  }
  return e;
}

test('mulberry32 is deterministic', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
});

test('spawn interval eases 1.10 → 0.42 s and speed 1.0 → 1.35×', () => {
  assert.ok(Math.abs(spawnInterval(0) - 1.1) < 1e-9);
  assert.ok(Math.abs(spawnInterval(45) - 0.42) < 1e-9);
  assert.ok(spawnInterval(20) < spawnInterval(10));
  assert.equal(speedMul(0), 1);
  assert.ok(Math.abs(speedMul(45) - 1.35) < 1e-9);
});

test('scoring rules', () => {
  assert.equal(multiplier(1), 1);
  assert.equal(multiplier(7), 1);
  assert.equal(multiplier(8), 2);
  assert.equal(multiplier(16), 3);
  assert.equal(pointsFor(9), 20);
  assert.equal(neededState('yellow', 'A'), 'left');
  assert.equal(neededState('yellow', 'B'), null);
  assert.equal(neededState('white', 'B'), 'left');
  assert.equal(neededState('red', 'B'), 'right');
  assert.equal(routedBin('right', 'right'), 'red');
});

test('same seed and no input give the same run', () => {
  const a = playRun(7);
  const b = playRun(7);
  assert.deepEqual(a.log!.marbles, b.log!.marbles);
  assert.equal(a.result!.score, b.result!.score);
  const c = playRun(8);
  assert.notDeepEqual(a.log!.marbles.map((m) => m.color), c.log!.marbles.map((m) => m.color));
});

test('countdown, then a 45 s run that ends once with a result', () => {
  const e = createEngine(1);
  const phases: string[] = [];
  let ends = 0;
  e.onPhase((p) => phases.push(p));
  e.onEnd(() => ends++);
  e.start({ runIndex: 3 });
  assert.equal(e.phase, 'countdown');
  for (let t = 0; t < COUNTDOWN_S - 0.05; t += 1 / 60) e.tick(1 / 60);
  assert.equal(e.phase, 'countdown');
  for (let i = 0; i < 60 * 47; i++) e.tick(1 / 60);
  assert.deepEqual(phases, ['countdown', 'running', 'ended']);
  assert.equal(ends, 1);
  const r = e.result!;
  assert.equal(r.runIndex, 3);
  assert.equal(r.durationS, 45);
  assert.equal(r.correct + r.lost, e.log!.marbles.filter((m) => m.bin).length);
  assert.ok(r.correct + r.lost > 30, `expected a full run of marbles, got ${r.correct + r.lost}`);
});

test('with no input every marble goes to yellow and only yellows score', () => {
  const e = playRun(11);
  const r = e.result!;
  const binned = e.log!.marbles.filter((m) => m.bin);
  assert.ok(binned.every((m) => m.bin === 'yellow'));
  assert.equal(r.correct, binned.filter((m) => m.color === 'yellow').length);
  assert.ok(r.lost > 0);
  assert.ok(r.score >= r.correct * 10);
  // ~60% of spawns need a gate change: with gates parked on yellow, yellow is about 40%
  const share = r.correct / binned.length;
  assert.ok(share > 0.2 && share < 0.6, `yellow share ${share}`);
});

test('pause stops time; resume adds a countdown', () => {
  const e = createEngine(2);
  e.start();
  for (let i = 0; i < 120; i++) e.tick(1 / 60);
  assert.equal(e.phase, 'running');
  const t0 = e.snapshot.t;
  e.pause();
  for (let i = 0; i < 600; i++) e.tick(1 / 60);
  assert.equal(e.snapshot.t, t0);
  e.resume();
  assert.equal(e.phase, 'countdown');
  for (let i = 0; i < 120; i++) e.tick(1 / 60);
  assert.equal(e.phase, 'running');
  assert.ok(e.snapshot.t > t0);
});

test('a re-simulation from (seed, flips) reproduces the run exactly', () => {
  const e = createEngine(99);
  e.start({ runIndex: 2 });
  let frame = 0;
  while (e.phase !== 'ended') {
    frame++;
    if (e.phase === 'running' && frame % 37 === 0) e.flip('A');
    if (e.phase === 'running' && frame % 53 === 0) e.flip('B');
    e.tick(1 / 60 + (frame % 3) * 0.003); // uneven frame times
  }
  const log = e.log!;
  assert.ok(log.flips.length > 20);
  assert.deepEqual(resimulate(log), log.marbles);
  assert.ok(e.result!.nearMiss, 'a run with losses has a near miss');
});

test('replay shows only the near-miss marble, loops twice, then holds', () => {
  const e = createEngine(5);
  e.start();
  let frame = 0;
  while (e.phase !== 'ended') {
    frame++;
    if (e.phase === 'running' && frame % 41 === 0) e.flip('A');
    e.tick(1 / 60);
  }
  const nm = e.result!.nearMiss!;
  assert.ok(nm);
  e.replay(nm, 1);
  assert.equal(e.view, 'replay');
  let sawMarble = false;
  for (let i = 0; i < 60 * 30 && !e.replayState!.holding; i++) {
    e.tick(1 / 60);
    assert.ok(e.snapshot.count <= 1);
    if (e.snapshot.count === 1) sawMarble = true;
  }
  assert.ok(sawMarble);
  assert.equal(e.replayState!.holding, true);
  assert.equal(e.replayState!.loop, 2);
});

test('a replay started from onEnd owns the snapshot from the same tick', () => {
  const e = createEngine(6);
  e.onEnd((r) => {
    if (r.nearMiss) e.replay(r.nearMiss, 0.35);
  });
  e.start();
  let frame = 0;
  while (e.phase !== 'ended') {
    frame++;
    if (e.phase === 'running' && frame % 29 === 0) e.flip('B');
    e.tick(1 / 60);
  }
  assert.equal(e.view, 'replay');
  assert.ok(e.snapshot.count <= 1);
});

test('attract mode runs without scoring and flips gates itself', () => {
  const e = createEngine(3);
  let autoFlips = 0;
  e.onFlip((f) => {
    if (f.source === 'auto') autoFlips++;
  });
  e.startAttract();
  for (let i = 0; i < 60 * 60; i++) e.tick(1 / 60);
  assert.equal(e.snapshot.score, 0);
  assert.ok(autoFlips > 10);
  assert.ok(e.snapshot.count > 0);
  assert.equal(STEP, 1 / 120);
});

test('layout curves match three.js CatmullRomCurve3 (centripetal), so marbles ride the rails', async () => {
  const { CatmullRomCurve3, Vector3 } = await import('three');
  const { TRACKS, TRACK_PATHS, pointAt, TRACK_IDS } = await import('../layout');
  const out = new Float32Array(3);
  for (const id of TRACK_IDS) {
    const c = new CatmullRomCurve3(TRACKS[id].map((p) => new Vector3(...p)), false, 'centripetal');
    c.arcLengthDivisions = 400;
    const len = c.getLength();
    assert.ok(Math.abs(len - TRACK_PATHS[id].length) < 0.002, `${id} length ${len} vs ${TRACK_PATHS[id].length}`);
    for (let k = 0; k <= 20; k++) {
      const u = k / 20;
      const want = c.getPointAt(u);
      pointAt(TRACK_PATHS[id], u * TRACK_PATHS[id].length, out, 0);
      const err = Math.hypot(want.x - out[0], want.y - out[1], want.z - out[2]);
      assert.ok(err < 0.004, `${id} u=${u} off by ${err.toFixed(4)} m`);
    }
  }
});

test('the demo bot plays well, logs its flips, leaves a timing near miss, and re-simulates exactly', () => {
  for (const seed of [1, 7, 42, 2026, 0xdead]) {
    const e = createEngine(seed);
    e.start({ runIndex: 1, bot: { seed: seed ^ 0x5eed } });
    let guard = 0;
    while (e.phase !== 'ended' && guard++ < 10000) e.tick(1 / 60);
    const r = e.result!;
    const log = e.log!;
    assert.ok(log.flips.length > 10, `seed ${seed}: the bot flips gates`);
    assert.ok(r.correct > r.lost, `seed ${seed}: good timing (${r.correct} saved, ${r.lost} lost)`);
    assert.ok(r.lost > 0, `seed ${seed}: imperfect timing`);
    assert.ok(r.nearMiss && r.nearMiss.kind !== 'wrong_way' && r.nearMiss.kind !== 'closest_save', `seed ${seed}: a timing near miss (${r.nearMiss?.caption})`);
    assert.deepEqual(resimulate(log), log.marbles);
  }
});

test('the same bot seed plays the same run', () => {
  const run = () => {
    const e = createEngine(99);
    e.start({ runIndex: 1, bot: { seed: 5 } });
    while (e.phase !== 'ended') e.tick(1 / 30);
    return e.log!.flips;
  };
  assert.deepEqual(run(), run());
});
