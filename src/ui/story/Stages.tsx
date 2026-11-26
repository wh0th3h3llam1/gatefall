'use client';

// How it works: a 4-stop range input drives the camera station and swaps the clause and the
// data-ui fragment. The fragment shows the real config from /api/config.
import { useEffect, useState } from 'react';
import type { PublicConfig } from '../../contracts/api';
import { SLIDER_STATIONS } from '../../contracts/stations';
import { sceneActions } from '../../state/sceneStore';
import { getConfig } from '../api';

const STAGES = [
  { name: 'Flag', clause: 'one flag holds both end screens' },
  { name: 'Metric', clause: 'pressing play again is the metric' },
  { name: 'Split', clause: 'half the players see the near miss' },
  { name: 'Ship', clause: 'the winner ships on the same flag' },
] as const;

function Fragment({ stage, cfg }: { stage: number; cfg: PublicConfig | null }) {
  const flag = cfg?.flag.name ?? 'end_screen';
  const control = cfg?.flag.control ?? 'scorecard';
  const variant = cfg?.flag.variant ?? 'near_miss';
  const metric = cfg?.metrics.primary ?? 'replay';
  switch (stage) {
    case 0:
      return (
        <dl className="st-frag-list">
          <div><dt>Flag</dt><dd><code>{flag}</code></dd></div>
          <div><dt>Control value</dt><dd><code>{control}</code></dd></div>
          <div><dt>Variant</dt><dd><code>{variant}</code></dd></div>
          <div><dt>Read at</dt><dd>the end of every run</dd></div>
        </dl>
      );
    case 1:
      return (
        <dl className="st-frag-list">
          <div><dt>Event</dt><dd><code>{metric}</code></dd></div>
          <div><dt>Sent by</dt><dd>the Play again button, once per press</dd></div>
          <div><dt>Primary metric</dt><dd>Replayed (occurrence)</dd></div>
          <div><dt>Guardrail</dt><dd>Runs finished</dd></div>
        </dl>
      );
    case 2:
      return (
        <dl className="st-frag-list">
          <div><dt>Rollout</dt><dd className="tnum">100%</dd></div>
          <div><dt>Split</dt><dd className="tnum"><code>{control}</code> 50 · <code>{variant}</code> 50</dd></div>
          <div><dt>Enrolled when</dt><dd>the first end screen renders</dd></div>
        </dl>
      );
    default:
      return (
        <pre className="st-frag-pre">
          <code>{`POST /api/v1/environments/***/
  experiments/{id}/complete/
{ "rollout_decision": "variant" }`}</code>
        </pre>
      );
  }
}

export function Stages() {
  const [stage, setStage] = useState(0);
  const [cfg, setCfg] = useState<{ data: PublicConfig; stub: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    getConfig()
      .then((c) => live && setCfg(c))
      .catch(() => {
        /* the fragment shows the contract names */
      });
    return () => {
      live = false;
    };
  }, []);

  const onChange = (v: number) => {
    setStage(v);
    sceneActions.setStation(SLIDER_STATIONS[v]);
  };

  const s = STAGES[stage];
  return (
    <section id="how-it-works" className="st-stages" data-ink="ground" data-attract="true" aria-labelledby="stages-title">
      <div className="st-stages-left">
        <h2 id="stages-title" className="sr-only">
          How it works
        </h2>
        <p key={stage} className="st-clause st-swap" aria-live="polite">
          {s.clause}
        </p>
        <div className="st-range">
          <label htmlFor="stage-range" className="st-range-label">
            Stage
          </label>
          <input
            id="stage-range"
            type="range"
            min={0}
            max={3}
            step={1}
            value={stage}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-valuetext={`Stage ${stage + 1} of 4: ${s.name}`}
          />
          <output htmlFor="stage-range" className="st-range-out tnum">
            Stage {stage + 1} of 4: {s.name}
          </output>
        </div>
      </div>
      <div className="st-stages-right on-field">
        <div key={stage} className="st-frag st-swap" data-ui>
          <p className="st-frag-title">{s.name}</p>
          <Fragment stage={stage} cfg={cfg?.data ?? null} />
          {cfg?.stub ? <p className="st-stub-note">Config from the contract: /api/config is not merged yet.</p> : null}
        </div>
      </div>
    </section>
  );
}
