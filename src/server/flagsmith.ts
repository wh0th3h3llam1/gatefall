// Single switch point for the Flagsmith admin wrapper + mapper used by app/api/**.
// M1 merge (Lead): calls now go through Agent D's real admin client and mapper.
// Only the upstream *types* still come from ./_flagsmithStub.
import 'server-only';
import { getAdmin, type AdminFetchOpts, type CompleteBody } from '@/flagsmith/admin';
import type { FsExperiment, FsExposuresEnvelope, FsResultsEnvelope, AdminCall } from './_flagsmithStub';

export type { AdminCall, AdminFetchOpts, CompleteBody, FsExperiment, FsExposuresEnvelope, FsResultsEnvelope };
export { mapExperiment, mapExposures, mapResults } from '@/flagsmith/mapResults';

function admin() {
  const a = getAdmin();
  if (!a) throw new Error('FLAGSMITH_ADMIN_API_KEY missing');
  return a;
}

export const getExperiment = (envKey: string, id: number, opts?: AdminFetchOpts) =>
  admin().getExperiment(envKey, id, opts) as Promise<AdminCall<FsExperiment>>;
export const getResults = (envKey: string, id: number, opts?: AdminFetchOpts) =>
  admin().getResults(envKey, id, opts) as Promise<AdminCall<FsResultsEnvelope>>;
export const getExposures = (envKey: string, id: number, opts?: AdminFetchOpts) =>
  admin().getExposures(envKey, id, opts) as Promise<AdminCall<FsExposuresEnvelope>>;
export const refreshResults = (envKey: string, id: number) => admin().refreshResults(envKey, id) as Promise<AdminCall<unknown>>;
export const completeExperiment = (envKey: string, id: number, body: CompleteBody) =>
  admin().completeExperiment(envKey, id, body) as Promise<AdminCall<FsExperiment>>;
