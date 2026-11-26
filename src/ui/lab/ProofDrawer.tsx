'use client';

// Proof drawer: the verbatim upstream JSON behind every figure (Radix Dialog as a right sheet).
import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import type { LabResults, ShipResult } from '../../contracts/api';

type Tab = 'experiment' | 'results' | 'ship';
const TABS: { id: Tab; label: string }[] = [
  { id: 'experiment', label: 'Experiment' },
  { id: 'results', label: 'Results' },
  { id: 'ship', label: 'Ship call' },
];

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

export function ProofDrawer({ data, shipCall, stub }: { data: LabResults | null; shipCall: ShipResult | null; stub: boolean }) {
  const [tab, setTab] = useState<Tab>('results');
  const [copied, setCopied] = useState(false);

  let line = '';
  let status: number | null = null;
  let ms: number | null = null;
  let body: unknown = null;
  if (tab === 'ship') {
    if (shipCall) {
      line = `${shipCall.upstream.method} ${shipCall.upstream.path}`;
      status = shipCall.upstream.status;
      body = { request: shipCall.upstream.requestBody, response: shipCall.upstream.responseBody };
    }
  } else if (data) {
    const path = data.upstream.path;
    line = `${data.upstream.method} ${tab === 'experiment' ? path.replace(/results\/?$/, '') : path}`;
    status = data.upstream.status;
    ms = data.upstream.ms;
    body = tab === 'experiment' ? data.raw.experiment : data.raw.results;
  }
  const json = body === null || body === undefined ? null : JSON.stringify(body, null, 2);

  const copy = async () => {
    if (!json) return;
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button type="button" className="btn-fork btn-fork--ground lab-btn" data-testid="proof-open">
          Proof
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="lab-overlay" />
        <Dialog.Content className="lab-sheet" aria-describedby="proof-desc">
          <div className="lab-sheet-head">
            <Dialog.Title className="lab-sheet-title">Proof</Dialog.Title>
            <Dialog.Close className="lab-close" aria-label="Close proof">
              Close
            </Dialog.Close>
          </div>
          <Dialog.Description id="proof-desc" className="lab-muted">
            The raw responses from Flagsmith’s API, as this page received them. Environment keys are redacted.
            {stub ? ' Fixture data: these are saved real responses, the lab API is not merged yet.' : ''}
          </Dialog.Description>
          <div className="lab-tabs" role="tablist" aria-label="Proof sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className="lab-tab"
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" className="lab-proof">
            {json ? (
              <>
                <dl className="lab-proof-meta tnum">
                  <div><dt>Request</dt><dd><code>{line}</code></dd></div>
                  <div><dt>Status</dt><dd>{status ?? '—'}</dd></div>
                  {ms !== null ? <div><dt>Duration</dt><dd>{ms} ms</dd></div> : null}
                  {data && tab !== 'ship' ? (
                    <div><dt>Fetched</dt><dd><time dateTime={data.fetchedAt}>{when.format(new Date(data.fetchedAt))}</time></dd></div>
                  ) : null}
                </dl>
                <button type="button" className="lab-copy" onClick={copy}>
                  {copied ? 'Copied' : 'Copy JSON'}
                </button>
                <pre className="lab-pre">
                  <code>{json}</code>
                </pre>
              </>
            ) : (
              <p className="lab-muted">{tab === 'ship' ? 'No ship call yet. It appears here after the experiment is shipped.' : 'Nothing fetched yet.'}</p>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
