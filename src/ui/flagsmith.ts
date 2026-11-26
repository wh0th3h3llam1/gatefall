// The one place the UI imports the browser Flagsmith client from.
// M1 merge (Lead): now Agent D's real client (src/flagsmith/client.ts).
export * from '../flagsmith/client';
export type { PlayerTraits as Traits, DebugState as FlagsmithDebugState } from '../flagsmith/client';
export const FLAGSMITH_IS_STUB = false;
