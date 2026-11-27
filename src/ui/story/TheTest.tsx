'use client';

import { useState } from 'react';
import type { EndScreenVariant } from '../../contracts/types';
import { HYPOTHESIS } from '../../flagsmith/names';
import { DEMO_RESULT } from '../../game/fixtures/demoTrace';
import { EndScreen } from '../EndScreen';

const OPTIONS: { value: EndScreenVariant; label: string }[] = [
  { value: 'scorecard', label: 'Scorecard' },
  { value: 'near_miss', label: 'Near miss' },
];

export function TheTest() {
  const [v, setV] = useState<EndScreenVariant>('near_miss');
  return (
    <section id="the-test" className="st-test" data-ink="ground" data-opaque="true" data-story-section data-station="split" aria-labelledby="test-title">
      <div className="st-disc" data-variant={v} aria-hidden="true" />
      <div className="st-test-card" data-reveal>
        <EndScreen key={v} preview result={DEMO_RESULT} variant={v} caption={v === 'near_miss' ? DEMO_RESULT.nearMiss?.caption : null} className="st-swap" />
        <p className="st-example-note">Example run</p>
      </div>
      <p className="st-test-fact">Shown to 50% of players, decided by Flagsmith</p>
      <div className="st-test-list" data-reveal>
        <fieldset className="st-radios">
          <legend className="st-legend">
            <h2 id="test-title" className="st-test-heading">
              two end screens
            </h2>
          </legend>
          {OPTIONS.map((o) => (
            <label key={o.value} className="st-radio" data-checked={v === o.value}>
              <input type="radio" name="end-screen" value={o.value} checked={v === o.value} onChange={() => setV(o.value)} />
              {o.label}
            </label>
          ))}
        </fieldset>
        <p className="st-hypothesis">{HYPOTHESIS}</p>
      </div>
    </section>
  );
}
