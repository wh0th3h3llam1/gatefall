'use client';

// The Ship confirm dialog (UI_SPEC §2.3): the decision, the exact request, and "Type SHIP".
import * as Dialog from '@radix-ui/react-dialog';
import { useState, type FormEvent } from 'react';
import type { EndScreenVariant } from '../../contracts/types';

export interface ShipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  winner: EndScreenVariant | null;
  experimentId: number | null;
  busy: boolean;
  error: string | null;
  onConfirm: (decision: 'variant' | 'control') => void;
}

export function ShipDialog({ open, onOpenChange, winner, experimentId, busy, error, onConfirm }: ShipDialogProps) {
  const [choice, setChoice] = useState<EndScreenVariant | null>(winner);
  const [typed, setTyped] = useState('');
  const decision = choice === 'near_miss' ? 'variant' : choice === 'scorecard' ? 'control' : null;
  const body = decision ? JSON.stringify(decision === 'variant' ? { rollout_decision: 'variant', rollout_variant: '<near_miss option id>' } : { rollout_decision: 'control' }) : '—';
  const ready = decision !== null && typed === 'SHIP' && !busy;
  const label = choice === 'scorecard' ? 'Ship scorecard' : 'Ship near miss';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready && decision) onConfirm(decision);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setChoice(winner);
          setTyped('');
        }
        onOpenChange(o);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="lab-overlay" />
        <Dialog.Content className="lab-dialog" aria-describedby="ship-desc">
          <Dialog.Title className="lab-sheet-title">Ship the winner</Dialog.Title>
          <Dialog.Description id="ship-desc" className="lab-muted">
            This completes the experiment in Flagsmith and rolls the chosen end screen out to everyone on the same flag. It can’t be undone from here.
          </Dialog.Description>
          <form onSubmit={submit} className="lab-ship-form">
            <fieldset className="lab-fieldset">
              <legend className="lab-label">Decision</legend>
              {(['near_miss', 'scorecard'] as const).map((v) => (
                <label key={v} className="lab-choice">
                  <input type="radio" name="decision" value={v} checked={choice === v} onChange={() => setChoice(v)} />
                  {v === 'near_miss' ? 'Near miss' : 'Scorecard'}
                  {winner === v ? <span className="lab-muted"> · Flagsmith’s leader</span> : null}
                </label>
              ))}
            </fieldset>
            <div>
              <p className="lab-label">Request</p>
              <pre className="lab-pre lab-pre--small">
                <code>{`POST /api/v1/environments/***/experiments/${experimentId ?? '{id}'}/complete/\n${body}`}</code>
              </pre>
            </div>
            <div>
              <label htmlFor="ship-confirm-text" className="lab-label">
                Type SHIP to confirm
              </label>
              <input
                id="ship-confirm-text"
                name="confirm"
                className="lab-input"
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="SHIP…"
              />
            </div>
            {error ? (
              <p className="lab-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="lab-dialog-actions">
              <button type="submit" className="btn-fork" disabled={!ready} data-testid="ship-confirm">
                {busy ? 'Shipping…' : label}
              </button>
              <Dialog.Close className="lab-close">Cancel</Dialog.Close>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
