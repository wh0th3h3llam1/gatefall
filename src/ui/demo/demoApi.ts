// The one import point for the demo client and the remote flags (M7).
// STUB until Agent D's branch merges. At merge the Lead swaps the two lines below to:
//   export * from '../../flagsmith/remote';
//   export * from '../../flagsmith/demoClient';
//   export const IS_DEMO_STUB = false;
// and deletes ./_demoStub.ts. Nothing else in B's code changes.
export {
  REMOTE_DEFAULTS,
  getRemoteFlags,
  subscribeRemoteFlags,
  DEMO_AVAILABLE,
  createDemoSession,
  IS_DEMO_STUB,
  type RemoteFlags,
  type DemoCall,
  type LabResultsResponse,
} from './_demoStub';
