// Single switch point for the Flagsmith admin wrapper + mapper used by app/api/**.
// TODO(merge D): replace with
//   export * from '@/flagsmith/admin';
//   export * from '@/flagsmith/mapResults';
// and delete ./_flagsmithStub.ts.
import 'server-only';
export * from './_flagsmithStub';
