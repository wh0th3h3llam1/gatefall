'use client';

// A large gate button. Pointer flips on pointerdown (no click delay); keyboard activation on the
// focused button (Enter/Space) arrives as a click with detail 0. F/J/←/→ are bound globally.
import type { GateId, GateState } from '../../contracts/types';
import type { FlipSource } from '../../game/engine';
import { ForkGlyph } from '../ForkGlyph';
import './play.css';

const KEYS: Record<GateId, [string, string]> = { A: ['F', '←'], B: ['J', '→'] };

export function GateButton({
  gate,
  state,
  disabled,
  onFlip,
}: {
  gate: GateId;
  state: GateState;
  disabled?: boolean;
  onFlip: (gate: GateId, source: FlipSource) => void;
}) {
  const [k1, k2] = KEYS[gate];
  return (
    <button
      type="button"
      className="pl-gate"
      data-testid={`gate-${gate}`}
      data-state={state}
      aria-pressed={state === 'right'}
      aria-label={`Gate ${gate}, currently ${state}`}
      aria-keyshortcuts={gate === 'A' ? 'F ArrowLeft' : 'J ArrowRight'}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        onFlip(gate, 'pointer');
      }}
      onClick={(e) => {
        if (e.detail === 0) onFlip(gate, 'key');
      }}
    >
      <ForkGlyph open={state} size={32} className="pl-gateGlyph" />
      <span className="pl-gateText">
        <span className="pl-gateName">Gate {gate}</span>
        <span className="pl-keys" aria-hidden="true">
          <kbd>{k1}</kbd>
          <kbd>{k2}</kbd>
        </span>
      </span>
    </button>
  );
}
