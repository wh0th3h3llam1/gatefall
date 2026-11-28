import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlayRoute } from '@/ui/play/PlayRoute';

export const metadata: Metadata = {
  title: 'Play · gatefall',
  description: 'Sort each marble into its colour in 45 seconds. Every run is part of a live Flagsmith A/B test.',
};

export default function Play() {
  return (
    <Suspense fallback={<main id="main" className="pl-play on-field" />}>
      <PlayRoute />
    </Suspense>
  );
}
