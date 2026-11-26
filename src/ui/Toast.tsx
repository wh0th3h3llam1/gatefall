'use client';

import { useEffect } from 'react';

/** A quiet status message. The live region always exists so screen readers hear the change. */
export function Toast({ message, onDone, ms = 9000 }: { message: string | null; onDone?: () => void; ms?: number }) {
  useEffect(() => {
    if (!message || !onDone) return;
    const id = setTimeout(onDone, ms);
    return () => clearTimeout(id);
  }, [message, onDone, ms]);
  return (
    <div role="status" aria-live="polite" className="gf-toast" data-open={message ? 'true' : 'false'}>
      {message}
    </div>
  );
}
