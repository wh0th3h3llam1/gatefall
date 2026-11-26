// node --test --experimental-strip-types. Node's ESM loader needs file extensions; the app code imports
// without them (bundler resolution), so a resolve hook adds `.ts` before the modules load.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GateFlip, MarbleRec } from '../../contracts/types';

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

const { computeNearMiss } = await import('../nearMiss');

const white = (id: number, extra: Partial<MarbleRec>): MarbleRec => ({ id, color: 'white', spawnT: 0, ...extra });

test('empty log gives null', () => {
  assert.equal(computeNearMiss([], []), null);
});

test('late: first flip to the needed state after the crossing, within 500 ms', () => {
  // white needs A=right, B=left. It crossed B while B was right, the player flipped B left 0.14 s later.
  const marbles: MarbleRec[] = [
    white(1, {
      crossedA: { t: 2.0, state: 'right' },
      crossedB: { t: 3.5, state: 'right' },
      bin: 'red',
      binT: 4.9,
      correct: false,
    }),
  ];
  const flips: GateFlip[] = [
    { gate: 'A', t: 1.0, to: 'right' },
    { gate: 'B', t: 1.2, to: 'right' },
    { gate: 'B', t: 3.64, to: 'left' },
  ];
  const nm = computeNearMiss(marbles, flips);
  assert.ok(nm);
  assert.equal(nm.kind, 'late');
  assert.equal(nm.gate, 'B');
  assert.equal(nm.marbleId, 1);
  assert.equal(nm.marginMs, 140);
  assert.equal(nm.caption, 'Late by 0.14 s at gate B');
  assert.ok(Math.abs(nm.trace.fromT - 1.9) < 1e-9);
  assert.ok(Math.abs(nm.trace.toT - 5.5) < 1e-9);
});

test('late beyond 500 ms does not qualify (falls back to wrong_way)', () => {
  const marbles: MarbleRec[] = [
    white(1, { crossedA: { t: 2.0, state: 'right' }, crossedB: { t: 3.5, state: 'right' }, bin: 'red', binT: 4.9, correct: false }),
  ];
  const flips: GateFlip[] = [
    { gate: 'A', t: 0.5, to: 'right' },
    { gate: 'B', t: 0.6, to: 'right' },
    { gate: 'B', t: 4.1, to: 'left' },
  ];
  const nm = computeNearMiss(marbles, flips);
  assert.ok(nm);
  assert.equal(nm.kind, 'wrong_way');
  assert.equal(nm.caption, 'Gate B was set the wrong way');
  assert.equal(nm.marginMs, 0);
});

test('early: a flip away from the needed state shortly before the crossing', () => {
  // yellow needs A=left. A was left, the player flipped it right 0.09 s before the marble got there.
  const marbles: MarbleRec[] = [
    { id: 4, color: 'yellow', spawnT: 1, crossedA: { t: 2.0, state: 'right' }, crossedB: { t: 3.4, state: 'left' }, bin: 'white', binT: 4.8, correct: false },
  ];
  const flips: GateFlip[] = [{ gate: 'A', t: 1.91, to: 'right' }];
  const nm = computeNearMiss(marbles, flips);
  assert.ok(nm);
  assert.equal(nm.kind, 'early');
  assert.equal(nm.gate, 'A');
  assert.equal(nm.marginMs, 90);
  assert.equal(nm.caption, 'Flipped 0.09 s too early at gate A');
});

test('the smallest margin wins across marbles and kinds', () => {
  const marbles: MarbleRec[] = [
    // late by 0.30 at A
    { id: 1, color: 'yellow', spawnT: 0, crossedA: { t: 2.0, state: 'right' }, crossedB: { t: 3.4, state: 'left' }, bin: 'white', binT: 4.8, correct: false },
    // early by 0.12 at B (red needs B right; B went left 0.12 s before)
    { id: 2, color: 'red', spawnT: 3, crossedA: { t: 5.0, state: 'right' }, crossedB: { t: 6.5, state: 'left' }, bin: 'white', binT: 7.9, correct: false },
  ];
  const flips: GateFlip[] = [
    { gate: 'A', t: 0.4, to: 'right' },
    { gate: 'A', t: 2.3, to: 'left' },
    { gate: 'A', t: 4.0, to: 'right' },
    { gate: 'B', t: 5.5, to: 'right' },
    { gate: 'B', t: 6.38, to: 'left' },
  ];
  const nm = computeNearMiss(marbles, flips);
  assert.ok(nm);
  assert.equal(nm.kind, 'early');
  assert.equal(nm.marbleId, 2);
  assert.equal(nm.marginMs, 120);
});

test('wrong_way: losses without a timing miss name the last lost marble', () => {
  const marbles: MarbleRec[] = [
    { id: 1, color: 'yellow', spawnT: 0, crossedA: { t: 1.0, state: 'right' }, crossedB: { t: 2.4, state: 'left' }, bin: 'white', binT: 3.8, correct: false },
    { id: 2, color: 'red', spawnT: 2, crossedA: { t: 3.0, state: 'left' }, bin: 'yellow', binT: 5.6, correct: false },
  ];
  const nm = computeNearMiss(marbles, []);
  assert.ok(nm);
  assert.equal(nm.kind, 'wrong_way');
  assert.equal(nm.marbleId, 2);
  assert.equal(nm.gate, 'A');
  assert.equal(nm.caption, 'Gate A was set the wrong way');
});

test('closest_save: no losses, the saving flip closest before its crossing', () => {
  const marbles: MarbleRec[] = [
    { id: 1, color: 'red', spawnT: 0, crossedA: { t: 1.0, state: 'right' }, crossedB: { t: 2.5, state: 'right' }, bin: 'red', binT: 3.9, correct: true },
    { id: 2, color: 'yellow', spawnT: 1, crossedA: { t: 4.0, state: 'left' }, bin: 'yellow', binT: 6.6, correct: true },
  ];
  const flips: GateFlip[] = [
    { gate: 'A', t: 0.5, to: 'right' },
    { gate: 'B', t: 2.2, to: 'right' },
    { gate: 'A', t: 3.93, to: 'left' },
  ];
  const nm = computeNearMiss(marbles, flips);
  assert.ok(nm);
  assert.equal(nm.kind, 'closest_save');
  assert.equal(nm.marbleId, 2);
  assert.equal(nm.gate, 'A');
  assert.equal(nm.marginMs, 70);
  assert.equal(nm.caption, 'Closest call: flipped 0.07 s before it arrived');
});

test('no losses and no flips gives null; marbles still on the track are ignored', () => {
  const marbles: MarbleRec[] = [
    { id: 1, color: 'yellow', spawnT: 0, crossedA: { t: 1.0, state: 'left' }, bin: 'yellow', binT: 3.6, correct: true },
    { id: 2, color: 'red', spawnT: 44, crossedA: { t: 44.9, state: 'left' } },
  ];
  assert.equal(computeNearMiss(marbles, []), null);
});
