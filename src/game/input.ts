// Gate input (03_AGENT_FRONTEND.md T1). Keyboard F/← → gate A, J/→ → gate B.
// No animation delay on key actions; the only debounce is 40 ms against the same gate.
import type { GateId } from '../contracts/types';
import type { Engine, FlipSource } from './engine';

export const FLIP_DEBOUNCE_MS = 40;

export const KEY_TO_GATE: Record<string, GateId> = {
  f: 'A',
  F: 'A',
  ArrowLeft: 'A',
  j: 'B',
  J: 'B',
  ArrowRight: 'B',
};

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/** Wraps engine.flip with the per-gate debounce. */
export function createFlipper(engine: Engine, now: () => number = () => performance.now()) {
  const last: Record<GateId, number> = { A: -Infinity, B: -Infinity };
  return function flip(gate: GateId, source: FlipSource) {
    const t = now();
    if (t - last[gate] < FLIP_DEBOUNCE_MS) return null;
    last[gate] = t;
    return engine.flip(gate, source);
  };
}

/** Binds F/J/←/→ on the window. Returns the cleanup. */
export function bindKeyboard(flip: (gate: GateId, source: FlipSource) => unknown): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const gate = KEY_TO_GATE[e.key];
    if (!gate) return;
    if (isTypingTarget(e.target)) return;
    e.preventDefault();
    flip(gate, 'key');
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
