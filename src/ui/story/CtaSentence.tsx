'use client';

import { useRouter } from 'next/navigation';
import { useRef, type FormEvent } from 'react';

export const HANDLE_KEY = 'gf.handle';

/** "play as [handle] / and beat the gate": the handle becomes a Flagsmith trait at identify. */
export function CtaSentence() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const handle = (input.current?.value ?? '').trim().slice(0, 16);
    try {
      if (handle) localStorage.setItem(HANDLE_KEY, handle);
      else localStorage.removeItem(HANDLE_KEY);
    } catch {
      /* storage blocked: play without a handle */
    }
    router.push('/play');
  };
  return (
    <section className="st-cta" data-ink="ground" data-opaque="true" aria-labelledby="cta-title">
      <form className="st-cta-form" onSubmit={onSubmit} data-reveal>
        <h2 id="cta-title" className="st-cta-line">
          <label htmlFor="handle">play as</label>{' '}
          <input
            ref={input}
            id="handle"
            name="handle"
            className="st-cta-input"
            type="text"
            autoComplete="nickname"
            spellCheck={false}
            maxLength={16}
            placeholder="your name…"
            aria-describedby="cta-note"
          />
          <br />
          and beat the{' '}
          <button type="submit" className="st-cta-submit">
            gate
          </button>
        </h2>
        <p id="cta-note" className="st-cta-note">
          Your name is stored as a Flagsmith trait. No account, no email.
        </p>
      </form>
    </section>
  );
}
