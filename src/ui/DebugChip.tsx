'use client';

// Dev-only (envLabel === 'development'): the Flagsmith state at a glance. Never rendered in prod.
import { useEffect, useState } from 'react';
import { IS_DEV_ENV } from './env';
import { FLAGSMITH_IS_STUB, getDebugState } from './flagsmith';

export function DebugChip() {
  const [s, setS] = useState<ReturnType<typeof getDebugState> | null>(null);
  useEffect(() => {
    if (!IS_DEV_ENV) return;
    const tick = () => setS(getDebugState());
    const id = setInterval(tick, 500);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, []);
  if (!IS_DEV_ENV || !s) return null;
  return (
    <aside className="gf-debug tnum" aria-label="Debug state (development only)" data-testid="debug-chip">
      <span>{s.envLabel}</span>
      <span title={s.identity ?? ''}>id {s.identity ? s.identity.slice(0, 11) + '…' : '—'}</span>
      <span>variant {s.variant ?? '—'}</span>
      <span>exposed {s.exposed ? 'yes' : 'no'}</span>
      <span>queued {s.queued}</span>
      {FLAGSMITH_IS_STUB ? <span className="gf-debug-stub">stub client</span> : null}
    </aside>
  );
}
