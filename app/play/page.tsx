import type { Metadata } from 'next';
import { PlayScreen } from '@/ui/play/PlayScreen';

export const metadata: Metadata = {
  title: 'Play · gatefall',
  description: 'Sort each marble into its colour in 45 seconds. Every run is part of a live Flagsmith A/B test.',
};

export default function Play() {
  return <PlayScreen />;
}
