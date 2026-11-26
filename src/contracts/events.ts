// Tiny typed in-app event bus (no dependency). Contract: 01_SHARED_CONTRACTS.md §5.
import type { BinId, GateId, GateState, RunResult } from './types';

export type BusEvents = {
  'gate:flip': { gate: GateId; to: GateState; t: number; source: 'key' | 'pointer' | 'auto' };
  'marble:binned': { id: number; bin: BinId; correct: boolean };
  'run:start': { runIndex: number };
  'run:end': RunResult;
  'endscreen:replay-click': { runIndex: number };
  'lab:shipped': { decision: 'variant' | 'control' };
};

type Handler<K extends keyof BusEvents> = (payload: BusEvents[K]) => void;

type AnyHandler = (payload: unknown) => void;
const handlers = new Map<keyof BusEvents, Set<AnyHandler>>();

export const bus = {
  on<K extends keyof BusEvents>(type: K, fn: Handler<K>): () => void {
    let set = handlers.get(type);
    if (!set) handlers.set(type, (set = new Set()));
    const h = fn as AnyHandler;
    set.add(h);
    return () => {
      set.delete(h);
    };
  },
  emit<K extends keyof BusEvents>(type: K, payload: BusEvents[K]): void {
    handlers.get(type)?.forEach((fn) => fn(payload));
  },
};
