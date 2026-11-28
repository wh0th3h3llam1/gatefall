'use client';

import { useSearchParams } from 'next/navigation';
import { DemoScreen } from '../demo/DemoScreen';
import { useDemoEnabled } from '../demo/useRemoteFlags';
import { PlayScreen } from './PlayScreen';

/** /play, or /play?demo=1 for the automatic demo (only when the demo client and demo_mode allow it). */
export function PlayRoute() {
  const demo = useSearchParams().get('demo') === '1';
  const enabled = useDemoEnabled();
  return demo && enabled ? <DemoScreen /> : <PlayScreen />;
}
