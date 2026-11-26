// The one place the UI imports the browser Flagsmith client from.
// Until Agent D's src/flagsmith/client.ts merges, this points at the contract-shaped stub.
// After the merge: `export * from '../flagsmith/client';`
export * from './_stubs/flagsmith';
export const FLAGSMITH_IS_STUB = true;
