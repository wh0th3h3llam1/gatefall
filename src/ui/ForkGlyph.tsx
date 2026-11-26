// The Fork motif (UI_SPEC §5) as a small glyph: stem + two quarter-arcs on a 24×24 grid.
// `open` highlights one branch (the gate-state arrow on the HUD buttons).
import type { GateState } from '../contracts/types';

export function ForkGlyph({ open, size = 24, className }: { open?: GateState; size?: number; className?: string }) {
  const dim = 'var(--fork-dim, currentColor)';
  const hi = 'var(--fork-hi, currentColor)';
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={4}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 22 V14" stroke={hi} />
      <path d="M12 14 C12 9 6 8 4 2" stroke={open === 'right' ? dim : hi} opacity={open === 'right' ? 0.35 : 1} />
      <path d="M12 14 C12 9 18 8 20 2" stroke={open === 'left' ? dim : hi} opacity={open === 'left' ? 0.35 : 1} />
    </svg>
  );
}
