import 'server-only';
import type { DataSource } from '@/contracts/types';

/** Results/experiment GETs are cached in the Next data cache for this long (contracts §9). */
export const RESULTS_REVALIDATE_S = 60;
export const resultsTag = (source: DataSource) => `results-${source}`;
