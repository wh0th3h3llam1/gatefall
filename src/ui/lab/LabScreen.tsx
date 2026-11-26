'use client';

// /lab (03_AGENT_FRONTEND.md T5, UI_SPEC §2.3): the rail with Flagsmith's live results, Proof,
// and the presenter's Ship lever. The rail is the complete 2D view; the canvas is enhancement.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ShipResult } from '../../contracts/api';
import { bus } from '../../contracts/events';
import type { DataSource, EndScreenVariant } from '../../contracts/types';
import { sceneActions, useSceneStore } from '../../state/sceneStore';
import { useLabStore } from '../../state/labStore';
import { operatorLogin, refreshResults, ship } from '../api';
import { useLabResults } from '../useLabResults';
import { LeverControl } from './LeverControl';
import { armCounts, fmtInt, fmtPct0, fmtPct1, primaryOf, whatThisMeans } from './meaning';
import { ProofDrawer } from './ProofDrawer';
import { ShipDialog } from './ShipDialog';
import { toSceneLab } from './sceneLab';
import { Towers2D } from './Towers2D';
import './lab.css';

const dayTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmtPct1(Math.abs(x))}%`;

function statusLine(status: string | undefined, startedAt: string | null | undefined, endedAt: string | null | undefined): string {
  if (!status) return 'No experiment found';
  if (status === 'running' && startedAt) return `Running since ${dayTime.format(new Date(startedAt))}`;
  if (status === 'completed' && endedAt) return `Completed ${dayTime.format(new Date(endedAt))}`;
  if (status === 'draft') return 'Not started yet';
  return status[0].toUpperCase() + status.slice(1);
}

export function LabScreen() {
  const params = useSearchParams();
  const source: DataSource = params.get('source') === 'sim' ? 'sim' : 'real';
  const { data, stub, error, errorStatus, reload } = useLabResults(source);
  const fetchedAt = useLabStore((s) => s.fetchedAt);
  const shipState = useSceneStore((s) => s.ship);

  // scene: the towers station, the towers' data, the shipped state on load
  useEffect(() => {
    sceneActions.setMode('lab');
    sceneActions.setStation('towers');
    return () => {
      sceneActions.setMode('story');
      sceneActions.setLab(null);
      sceneActions.setShip('idle');
    };
  }, []);
  useEffect(() => {
    if (!data) return;
    const lab = toSceneLab(data);
    sceneActions.setLab(lab);
    if (lab.shipped) sceneActions.setShip('shipped');
    else if (useSceneStore.getState().ship === 'shipped') sceneActions.setShip('idle');
  }, [data]);

  const m = primaryOf(data);
  const n = armCounts(data);
  const lab = data ? toSceneLab(data) : null;
  const notComputed = !data?.results || !m;
  const showError = !!error && data?.error?.code !== 'NOT_COMPUTED';
  const others = data?.results?.metrics.filter((x) => x.role !== 'primary') ?? [];

  // Refresh: POST (Flagsmith answers 202), then refetch until as_of changes
  const [refresh, setRefresh] = useState<{ busy: boolean; msg: string | null; retryAt: number | null }>({ busy: false, msg: null, retryAt: null });
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!refresh.retryAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [refresh.retryAt]);
  const retryLeft = refresh.retryAt ? Math.max(0, Math.ceil((refresh.retryAt - now) / 1000)) : 0;
  const onRefresh = async () => {
    setRefresh({ busy: true, msg: null, retryAt: null });
    try {
      const r = await refreshResults(source);
      if (!r.data.ok) {
        const retryAt = r.data.retryAfterS ? Date.now() + r.data.retryAfterS * 1000 : null;
        setNow(Date.now());
        setRefresh({ busy: false, msg: 'Flagsmith allows a refresh every 5 minutes.', retryAt });
        return;
      }
      setRefresh({ busy: true, msg: 'Flagsmith is recomputing…', retryAt: null });
      const before = useLabStore.getState().results[source]?.results?.asOf ?? null;
      for (let i = 0; i < 10; i++) {
        await new Promise((res) => setTimeout(res, i === 0 ? 2000 : 8000));
        await reload();
        const after = useLabStore.getState().results[source]?.results?.asOf ?? null;
        if (after !== before || r.stub) {
          setRefresh({ busy: false, msg: 'Updated.', retryAt: null });
          return;
        }
      }
      setRefresh({ busy: false, msg: 'Still recomputing. The page checks again every minute.', retryAt: null });
    } catch {
      setRefresh({ busy: false, msg: 'Refresh failed. Try again in a minute.', retryAt: null });
    }
  };

  // Ship: operator passcode, lever or button, dialog, POST
  const [operator, setOperator] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passBusy, setPassBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [shipError, setShipError] = useState<string | null>(null);
  const [shipCall, setShipCall] = useState<ShipResult | null>(null);
  const [shipStub, setShipStub] = useState(false);
  const pass = useRef<HTMLInputElement>(null);

  const onUnlock = async (e: FormEvent) => {
    e.preventDefault();
    const code = pass.current?.value ?? '';
    if (!code) return;
    setPassBusy(true);
    setPassError(null);
    try {
      const r = await operatorLogin(code);
      if (r.data.ok) setOperator(true);
      else setPassError(r.data.status === 429 ? 'Too many tries. Wait 10 minutes.' : 'That passcode didn’t work.');
    } catch {
      setPassError('The lab didn’t answer. Try again.');
    } finally {
      setPassBusy(false);
    }
  };

  const openDialog = useCallback(() => {
    setShipError(null);
    setDialogOpen(true);
    sceneActions.setShip('confirming');
  }, []);
  const onDialogChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open && useSceneStore.getState().ship === 'confirming') sceneActions.setShip('idle');
  };
  const onConfirm = async (decision: 'variant' | 'control') => {
    sceneActions.setShip('shipping');
    setShipError(null);
    try {
      const r = await ship(source, decision);
      setShipCall(r.data);
      setShipStub(r.stub);
      if (r.data.ok) {
        const shipped: EndScreenVariant = decision === 'variant' ? 'near_miss' : 'scorecard';
        const cur = useSceneStore.getState().lab;
        if (cur) sceneActions.setLab({ ...cur, shipped });
        sceneActions.setShip('shipped');
        bus.emit('lab:shipped', { decision });
        setDialogOpen(false);
        void reload();
      } else {
        sceneActions.setShip('error');
        if (r.data.error?.code === 'NOT_OPERATOR') setOperator(false);
        const next = r.data.error?.code === 'NOT_OPERATOR' ? 'Unlock with the passcode again.' : r.data.error?.code === 'ALREADY_COMPLETED' ? 'Reload to see the shipped state.' : 'Check the Proof drawer, then try again.';
        setShipError(`${r.data.error?.message ?? 'Flagsmith refused the ship call.'} (status ${r.data.upstream.status}). ${next}`);
      }
    } catch {
      sceneActions.setShip('error');
      setShipError('The lab didn’t answer, so nothing was shipped. Try again.');
    }
  };

  const shipped = lab?.shipped ?? null;
  const shippedAt = data?.experiment?.endedAt;
  const winner = lab?.winner ?? null;

  return (
    <div className="lab">
      <header className="lab-bar">
        <Link href="/" className="lab-mark" aria-label="gatefall, home">
          gatefall
        </Link>
        <nav aria-label="Main" className="lab-bar-links">
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/lab" aria-current="page">
            Lab
          </Link>
          <Link href="/play" className="btn-fork lab-bar-play">
            Play
          </Link>
        </nav>
      </header>
      <main id="main" className="lab-main">
        <aside className="lab-rail" aria-labelledby="lab-title">
          <nav className="lab-sources" aria-label="Data source">
            <Link href="/lab?source=real" data-testid="lab-source-real" aria-current={source === 'real' ? 'page' : undefined} className="lab-source" replace scroll={false}>
              Real players
            </Link>
            <Link href="/lab?source=sim" data-testid="lab-source-sim" aria-current={source === 'sim' ? 'page' : undefined} className="lab-source" replace scroll={false}>
              Simulated traffic
            </Link>
          </nav>
          {source === 'sim' ? <p className="lab-sim-note">SIMULATED: scripted identities in Flagsmith’s simulation environment, not players.</p> : null}
          {stub ? <p className="lab-stub-note">Fixture data: the lab API is not merged yet. These are saved real responses from the simulation environment.</p> : null}

          <h1 id="lab-title" className="lab-title">
            {data?.experiment?.name ?? 'End-screen near miss'}
          </h1>
          <p className="lab-muted">{data ? statusLine(data.experiment?.status, data.experiment?.startedAt, data.experiment?.endedAt) : 'Loading…'}</p>
          <p className="lab-hypothesis">{data?.experiment?.hypothesis}</p>

          {showError && data ? (
            <p className="lab-error" role="status">
              Flagsmith didn’t answer{errorStatus ? ` (status ${errorStatus})` : ''}.{' '}
              {fetchedAt ? `Showing the result from ${clock.format(new Date(fetchedAt))}. ` : ''}Try Refresh in a minute.
            </p>
          ) : null}
          {showError && !data ? (
            <p className="lab-error" role="status">
              Flagsmith didn’t answer. Try Refresh in a minute.
            </p>
          ) : null}

          {data && notComputed ? (
            <p className="lab-empty">
              Collecting data. Flagsmith shows results once each version has 50 players. Right now: {fmtInt(n.control)} and {fmtInt(n.near_miss)}.
            </p>
          ) : null}

          {m ? (
            <>
              <table className="lab-table tnum">
                <caption className="lab-label">{m.name} (primary)</caption>
                <thead>
                  <tr>
                    <th scope="col">Version</th>
                    <th scope="col">Players</th>
                    <th scope="col">Replayed</th>
                    <th scope="col">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {m.variants.map((v) => (
                    <tr key={v.key}>
                      <th scope="row">
                        <span className="lab-swatch" data-key={v.key} aria-hidden="true" />
                        {v.key === 'control' ? 'Scorecard' : 'Near miss'}
                      </th>
                      <td>{fmtInt(v.n)}</td>
                      <td>{fmtInt(v.sum)}</td>
                      <td>{fmtPct1(v.mean)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="lab-chance">
                <p className="lab-label">Chance near miss is better</p>
                <p className="lab-chance-value tnum">{m.inference ? `${fmtPct0(m.inference.chanceToWin)}%` : '—'}</p>
                {m.inference ? (
                  <p className="tnum">
                    Lift {signed(m.inference.lift)} · 95% interval {signed(m.inference.ciLow)} to {signed(m.inference.ciHigh)}
                  </p>
                ) : null}
              </div>
            </>
          ) : null}

          {data ? (
            <div className="lab-meaning">
              <p className="lab-label">What this means</p>
              <p data-testid="what-this-means">{whatThisMeans(data)}</p>
            </div>
          ) : null}

          {others.length ? (
            <table className="lab-table lab-table--small tnum">
              <caption className="lab-label">Other metrics</caption>
              <thead>
                <tr>
                  <th scope="col">Metric</th>
                  <th scope="col">Scorecard</th>
                  <th scope="col">Near miss</th>
                  <th scope="col">Lift</th>
                </tr>
              </thead>
              <tbody>
                {others.map((x) => (
                  <tr key={x.metricId}>
                    <th scope="row">
                      {x.name} <span className="lab-muted">({x.role})</span>
                    </th>
                    <td>{x.variants.find((v) => v.key === 'control')?.mean.toFixed(2) ?? '—'}</td>
                    <td>{x.variants.find((v) => v.key === 'near_miss')?.mean.toFixed(2) ?? '—'}</td>
                    <td>{x.inference ? signed(x.inference.lift) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}

          <p className="lab-muted tnum">
            {data?.results?.asOf ? <>As of <time dateTime={data.results.asOf}>{dayTime.format(new Date(data.results.asOf))}</time></> : 'Not computed yet'}
          </p>
          <div className="lab-actions">
            <button type="button" className="btn-fork lab-btn" onClick={onRefresh} disabled={refresh.busy || retryLeft > 0}>
              {refresh.busy ? 'Refreshing…' : retryLeft > 0 ? `Refresh in ${Math.floor(retryLeft / 60)}:${String(retryLeft % 60).padStart(2, '0')}` : 'Refresh results'}
            </button>
            <ProofDrawer data={data} shipCall={shipCall} stub={stub || shipStub} />
          </div>
          <p className="lab-muted" role="status" aria-live="polite">
            {refresh.msg}
          </p>

          <section className="lab-ship" aria-labelledby="ship-title">
            <h2 id="ship-title" className="lab-label">
              Ship
            </h2>
            <div className="lab-ship-row">
              <LeverControl locked={!operator || !!shipped} hold={dialogOpen || !!shipped || shipState === 'shipping'} onPulled={openDialog} />
              <div className="lab-ship-body">
                {shipped ? (
                  <p className="lab-shipped" data-testid="shipped-badge">
                    Shipped: {shipped}
                    {shippedAt ? ` at ${clock.format(new Date(shippedAt))}` : ''}
                    {shipStub ? ' (stub: nothing was sent to Flagsmith)' : ''}
                  </p>
                ) : operator ? (
                  <>
                    <p>{winner ? `Flagsmith’s leader: ${winner === 'near_miss' ? 'near miss' : 'scorecard'}.` : 'No version is clearly ahead yet. You can still ship either one.'}</p>
                    <button type="button" className="btn-fork btn-fork--ink lab-btn" data-testid="ship-open" onClick={openDialog}>
                      Ship the winner…
                    </button>
                  </>
                ) : (
                  <form onSubmit={onUnlock} className="lab-pass">
                    <p>Shipping is done by the presenter.</p>
                    <label htmlFor="op-pass" className="lab-label">
                      Presenter passcode
                    </label>
                    <div className="lab-pass-row">
                      <input ref={pass} id="op-pass" name="passcode" type="password" autoComplete="current-password" className="lab-input" aria-describedby={passError ? 'op-pass-error' : undefined} />
                      <button type="submit" className="btn-fork btn-fork--ground lab-btn" disabled={passBusy}>
                        {passBusy ? 'Checking…' : 'Unlock'}
                      </button>
                    </div>
                    {passError ? (
                      <p id="op-pass-error" className="lab-error" role="alert">
                        {passError}
                      </p>
                    ) : null}
                  </form>
                )}
                {shipError && !dialogOpen ? (
                  <p className="lab-error" role="alert">
                    {shipError}
                  </p>
                ) : null}
              </div>
            </div>
          </section>
        </aside>
        <section className="lab-canvas on-field" aria-label="Towers">
          <Towers2D lab={lab} />
        </section>
      </main>
      <ShipDialog
        open={dialogOpen}
        onOpenChange={onDialogChange}
        winner={winner}
        experimentId={data?.experiment?.id ?? null}
        busy={shipState === 'shipping'}
        error={shipError}
        onConfirm={onConfirm}
      />
    </div>
  );
}
