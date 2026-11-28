'use client';

// Live results: the figures from Flagsmith's results API (source=real), fetched once the section
// comes into view, then every 60 s while visible.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { rollFigures } from '../../motion/reveal';
import { sceneActions } from '../../state/sceneStore';
import { armCounts, fmtInt, fmtPct0, primaryOf } from '../lab/meaning';
import { toSceneLab } from '../lab/sceneLab';
import { useLabResults } from '../useLabResults';

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** A figure; a word ("collecting") is set smaller so it fits. */
function Figure({ value }: { value: string }) {
  const word = /[a-z]/i.test(value);
  // data-roll: A's rollFigures rolls the digits up once; the key remounts the node when the value changes
  return (
    <p key={value} className={`st-figure tnum${word ? ' st-figure--word' : ''}`} data-roll={word ? undefined : ''}>
      {value}
    </p>
  );
}

export function SoFar() {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { data, error } = useLabResults('real', { enabled: seen });
  useEffect(() => {
    if (data) sceneActions.setLab(toSceneLab(data));
  }, [data]);
  useEffect(() => {
    if (data) return rollFigures(ref.current);
  }, [data]);

  const m = primaryOf(data);
  const n = armCounts(data);
  const rate = (k: 'control' | 'near_miss') => {
    const v = m?.variants.find((x) => x.key === k);
    return v && v.n > 0 ? `${fmtPct0(v.mean)}%` : 'collecting';
  };
  const asOf = data?.results?.asOf ?? data?.fetchedAt ?? null;

  return (
    <section
      ref={ref}
      id="live-results"
      className="st-live"
      data-story-block
      data-opaque="true"
      data-story-section
      data-station="split"
      data-station-to="towers"
      aria-labelledby="live-title"
    >
      <h2 id="live-title" className="st-section-title">
        Live results
      </h2>
      <div className="st-live-row">
        <div className="st-live-fig" data-reveal>
          <Figure value={data ? fmtInt(n.control + n.near_miss) : '–'} />
          <p className="st-live-cap">players in the test</p>
        </div>
        <div className="st-live-fig" data-arm="control" data-reveal>
          <Figure value={data ? rate('control') : '–'} />
          <p className="st-live-cap">played again after the scorecard</p>
        </div>
        <div className="st-live-fig" data-arm="variant" data-reveal>
          <Figure value={data ? rate('near_miss') : '–'} />
          <p className="st-live-cap">played again after the near miss</p>
        </div>
      </div>
      <p className="st-live-meta">
        {asOf ? (
          <>
            As of <time dateTime={asOf}>{time.format(new Date(asOf))}</time>, from Flagsmith’s results API.{' '}
          </>
        ) : (
          <>From Flagsmith’s results API. </>
        )}
        <Link href="/lab" className="link">
          Open the lab
        </Link>
        {error ? <span className="st-live-error"> Flagsmith didn’t answer. Showing the last result we have.</span> : null}
      </p>
    </section>
  );
}
