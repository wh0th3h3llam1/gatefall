'use client';

// So far: the live figures from Flagsmith's results API (source=real), fetched once the section
// comes into view, then every 60 s while visible.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { sceneActions } from '../../state/sceneStore';
import { armCounts, fmtInt, fmtPct0, primaryOf } from '../lab/meaning';
import { toSceneLab } from '../lab/sceneLab';
import { useLabResults } from '../useLabResults';

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** A figure; a word ("collecting") is set smaller so it fits the narrow tiles. */
function Figure({ value }: { value: string }) {
  const word = /[a-z]/i.test(value);
  return <p className={`st-figure tnum${word ? ' st-figure--word' : ''}`}>{value}</p>;
}

export function SoFar() {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { data, stub, error } = useLabResults('real', { enabled: seen });
  useEffect(() => {
    if (data) sceneActions.setLab(toSceneLab(data));
  }, [data]);

  const m = primaryOf(data);
  const n = armCounts(data);
  const rate = (k: 'control' | 'near_miss') => {
    const v = m?.variants.find((x) => x.key === k);
    return v && v.n > 0 ? `${fmtPct0(v.mean)}%` : 'collecting';
  };
  const asOf = data?.results?.asOf ?? data?.fetchedAt ?? null;

  return (
    <section ref={ref} id="so-far" className="st-sofar" data-ink="accent" aria-labelledby="sofar-title">
      <div className="st-tile st-tile--1">
        <Figure value={data ? fmtInt(n.control + n.near_miss) : '—'} />
        <p className="st-tile-caption">players in the test</p>
      </div>
      <h2 id="sofar-title" className="st-sofar-title">
        so far
      </h2>
      <div className="st-tile st-tile--2">
        <Figure value={data ? rate('control') : '—'} />
        <p className="st-tile-caption">replayed after a scorecard</p>
      </div>
      <div className="st-tile st-tile--3">
        <Figure value={data ? rate('near_miss') : '—'} />
        <p className="st-tile-caption">replayed after a near miss</p>
      </div>
      <p className="st-sofar-meta">
        {asOf ? <>As of <time dateTime={asOf}>{time.format(new Date(asOf))}</time> · </> : null}
        from Flagsmith’s results API ·{' '}
        <Link href="/lab" className="link">
          Open the lab
        </Link>
        {error ? <span className="st-sofar-error"> Flagsmith didn’t answer. Showing the last result we have.</span> : null}
        {stub ? <span className="st-stub-note"> Fixture data: the results API is not merged yet.</span> : null}
      </p>
    </section>
  );
}
