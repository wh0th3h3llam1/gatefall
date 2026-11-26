'use client';

// HUD: wordmark, timer, score and streak. Numbers are written to the DOM from the frame loop,
// so React does not re-render 60 times a second.
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { onFrame } from '../../game/loop';
import { multiplier } from '../../game/scoring';
import './play.css';

export function formatClock(timeLeft: number): string {
  const s = Math.max(0, Math.ceil(timeLeft - 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function Hud() {
  const timer = useRef<HTMLSpanElement>(null);
  const score = useRef<HTMLSpanElement>(null);
  const streak = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let lastClock = '';
    let lastScore = -1;
    let lastMul = -1;
    return onFrame((e) => {
      const snap = e.snapshot;
      const showRun = e.view === 'live';
      const clock = formatClock(showRun ? snap.timeLeft : e.result ? 0 : 45);
      if (clock !== lastClock && timer.current) timer.current.textContent = lastClock = clock;
      const sc = showRun ? snap.score : e.result?.score ?? 0;
      if (sc !== lastScore && score.current) score.current.textContent = String((lastScore = sc));
      const mul = showRun ? multiplier(snap.streak) : 1;
      if (mul !== lastMul && streak.current) {
        lastMul = mul;
        streak.current.textContent = mul > 1 ? `×${mul}` : '';
      }
    });
  }, []);

  return (
    <header className="pl-hud">
      <Link href="/" className="pl-wordmark" aria-label="gatefall, back to the story">
        gatefall
      </Link>
      <p className={`pl-timer tnum`}>
        <span className="sr-only">Time left </span>
        <span ref={timer}>0:45</span>
      </p>
      <p className={`pl-score tnum`}>
        <span className="sr-only">Score </span>
        <span ref={score}>0</span>
        <span ref={streak} className="pl-streak" />
      </p>
    </header>
  );
}
