import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LabScreen } from '@/ui/lab/LabScreen';

export const metadata: Metadata = {
  title: 'Lab · gatefall',
  description: 'Live results of the gatefall end-screen experiment, straight from Flagsmith, and the lever that ships the winner.',
};

export default function Lab() {
  return (
    <Suspense fallback={<main id="main" className="lab-loading">Loading the lab…</main>}>
      <LabScreen />
    </Suspense>
  );
}
