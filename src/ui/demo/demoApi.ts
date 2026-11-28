// The one import point for the demo client and the remote flags (M7).
// Lead (M7 merge): swapped B's stub for Agent D's real clients.
export * from '../../flagsmith/remote';
export * from '../../flagsmith/demoClient';
export type { LabResultsResponse } from '../../contracts/api';
export const IS_DEMO_STUB = false;
