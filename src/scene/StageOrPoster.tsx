'use client';
// <StageOrPoster/>: the Stage when WebGL works, public/poster.webp when it does not. Owner: Agent A.
// The Stage is loaded client-only (next/dynamic, ssr: false) so three never runs on the server.
import dynamic from 'next/dynamic';
import { Component, useSyncExternalStore, type ReactNode } from 'react';
import type { StageProps } from './Stage';
import { canUseWebGL } from './webgl';

const Stage = dynamic(() => import('./Stage'), { ssr: false });

export function Poster({ className }: { className?: string }) {
  return (
    <div data-testid="stage-poster" className={className} style={{ position: 'absolute', inset: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/poster.webp"
        alt="The gatefall marble machine: a brass and enamel run with two gates sorting yellow, white and red marbles into bins."
        style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 42%' }}
        decoding="async"
      />
    </div>
  );
}

/** A context lost or a shader failure falls back to the poster instead of a blank band. */
class StageBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const noop = () => () => {};

export function StageOrPoster(props: StageProps) {
  // null on the server and the first client render, so hydration matches
  const ok = useSyncExternalStore(noop, canUseWebGL, () => null as boolean | null);
  if (ok === null) return null;
  if (!ok) return <Poster className={props.className} />;
  return (
    <StageBoundary fallback={<Poster className={props.className} />}>
      <Stage {...props} />
    </StageBoundary>
  );
}

export default StageOrPoster;
