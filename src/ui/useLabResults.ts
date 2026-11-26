'use client';

// SWR-style results fetch: keeps the last good response per source in labStore, refetches every
// 60 s while the page is visible, and keeps showing the last result when a fetch fails.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LabResults } from '../contracts/api';
import type { DataSource } from '../contracts/types';
import { useLabStore } from '../state/labStore';
import { getResults } from './api';

export interface LabResultsState {
  data: LabResults | null;
  stub: boolean;
  loading: boolean;
  /** last failure, while `data` may still hold an older good result */
  error: string | null;
  reload: () => Promise<void>;
}

export function useLabResults(source: DataSource, opts: { enabled?: boolean; pollMs?: number } = {}): LabResultsState {
  const { enabled = true, pollMs = 60_000 } = opts;
  const data = useLabStore((s) => s.results[source] ?? null);
  const loading = useLabStore((s) => s.loading);
  const error = useLabStore((s) => s.error);
  const [stub, setStub] = useState(false);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    useLabStore.setState({ loading: true, source });
    try {
      const r = await getResults(source);
      if (my !== seq.current) return;
      setStub(r.stub);
      useLabStore.setState((s) => ({
        results: { ...s.results, [source]: r.data },
        loading: false,
        error: r.data.error ? r.data.error.message : null,
        fetchedAt: r.data.fetchedAt,
      }));
    } catch (e) {
      if (my !== seq.current) return;
      useLabStore.setState({ loading: false, error: e instanceof Error ? e.message : 'Request failed' });
    }
  }, [source]);

  useEffect(() => {
    if (!enabled) return;
    let id: ReturnType<typeof setInterval> | null = null;
    const startPoll = () => {
      if (id === null) id = setInterval(() => void reload(), pollMs);
    };
    const stopPoll = () => {
      if (id !== null) clearInterval(id);
      id = null;
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void reload();
        startPoll();
      } else stopPoll();
    };
    const first = setTimeout(() => void reload(), 0);
    startPoll();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(first);
      stopPoll();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enabled, pollMs, reload]);

  return { data, stub, loading, error, reload };
}
