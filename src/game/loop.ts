// The requestAnimationFrame loop that drives the engine (not R3F's frame loop).
// Frame subscribers (the HUD, the 2D debug view) run after each tick and write the DOM directly.
import type { Engine } from './engine';

type FrameFn = (engine: Engine, dt: number) => void;
const frameFns = new Set<FrameFn>();

export function onFrame(fn: FrameFn): () => void {
  frameFns.add(fn);
  return () => {
    frameFns.delete(fn);
  };
}

/** Starts the loop. `speed` multiplies dt (dev-only ?speed=10). Returns a stop function. */
export function startLoop(engine: Engine, opts: { speed?: number } = {}): () => void {
  const speed = opts.speed && opts.speed > 0 ? opts.speed : 1;
  let raf = 0;
  let last = -1;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    engine.tick(dt * speed);
    frameFns.forEach((fn) => fn(engine, dt));
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
