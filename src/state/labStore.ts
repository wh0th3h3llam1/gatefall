// Lab data store (03_AGENT_FRONTEND.md T2): the last results per source and the fetch state.
import { create } from 'zustand';
import type { LabResults } from '../contracts/api';
import type { DataSource } from '../contracts/types';

export interface LabState {
  source: DataSource;
  results: Partial<Record<DataSource, LabResults>>;
  loading: boolean;
  error: string | null;
  fetchedAt: string | null;
}

export const useLabStore = create<LabState>()(() => ({
  source: 'real',
  results: {},
  loading: false,
  error: null,
  fetchedAt: null,
}));
