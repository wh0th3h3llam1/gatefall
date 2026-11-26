'use client';

// The end-screen card. /play renders it live; the story page's "The test" section renders the
// same component with `preview` (no focus steal, no tracking, sample numbers).
// Both arms render this card identically and at the same moment; the near-miss caption and
// replay are the only difference, and they live outside the card on /play.
import Link from 'next/link';
import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import type { EndScreenVariant, RunResult } from '../contracts/types';
import './endscreen.css';

const num = new Intl.NumberFormat('en-US');

export interface EndScreenProps {
  result: Pick<RunResult, 'score' | 'correct' | 'lost' | 'bestStreak'>;
  variant: EndScreenVariant;
  /** story-page preview: static, nothing is tracked */
  preview?: boolean;
  /** shown inside the card (preview only; /play places the caption beside the replay) */
  caption?: string | null;
  onPlayAgain?: () => void;
  className?: string;
}

export function EndScreen({ result, variant, preview = false, caption, onPlayAgain, className }: EndScreenProps) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!preview) btn.current?.focus({ preventScroll: true });
  }, [preview]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    // keyboard auto-repeat never fires a replay
    if (e.repeat) e.preventDefault();
  };
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onPlayAgain?.();
  };

  return (
    <section
      className={`es-card on-ground ${preview ? 'es-preview' : ''} ${className ?? ''}`}
      data-testid={preview ? undefined : 'endscreen'}
      data-variant={variant}
      aria-labelledby={preview ? undefined : 'endscreen-score'}
      aria-label={preview ? `${variant === 'near_miss' ? 'Near miss' : 'Scorecard'} end screen, preview` : undefined}
    >
      <p id={preview ? undefined : 'endscreen-score'} className={`es-score tnum`}>
        <span className="sr-only">Score </span>
        {num.format(result.score)}
      </p>
      <p className={`es-stats tnum`}>
        {result.correct} sorted · {result.lost} lost · best streak {result.bestStreak}
      </p>
      {preview && caption ? <p className="es-inlineCaption">{caption}</p> : null}
      <div className="es-actions">
        {preview ? (
          <span className="btn-fork" aria-hidden="true">
            Play again
          </span>
        ) : (
          <button ref={btn} type="button" className="btn-fork" data-testid="play-again" onKeyDown={onKeyDown} onClick={onClick}>
            Play again
          </button>
        )}
        {preview ? null : (
          <Link href="/" className={`link es-back`}>
            Back to the story
          </Link>
        )}
      </div>
    </section>
  );
}
