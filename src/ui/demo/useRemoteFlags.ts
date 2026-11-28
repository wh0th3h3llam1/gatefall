'use client';

import { useSyncExternalStore } from 'react';
import { DEMO_AVAILABLE, REMOTE_DEFAULTS, getRemoteFlags, subscribeRemoteFlags, type RemoteFlags } from './demoApi';

/** The remote flags (demo_mode, site_banner, demo_speed), live. Defaults on the server. */
export function useRemoteFlags(): RemoteFlags {
  return useSyncExternalStore(subscribeRemoteFlags, getRemoteFlags, () => REMOTE_DEFAULTS);
}

/** "Run the demo" shows only when the demo client exists and demo_mode is on. */
export function useDemoEnabled(): boolean {
  const f = useRemoteFlags();
  return DEMO_AVAILABLE && f.demoMode;
}
