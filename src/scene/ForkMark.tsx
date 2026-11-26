// The Fork motif as an SVG component. Owner: Agent A. UI_SPEC §5.
// 24×24 grid: stem M12 24 V14, arcs M12 14 C12 9 6 8 4 2 and M12 14 C12 9 18 8 20 2, stroke 4, round caps.
// The stem ends at y=22 so the round cap stays inside the viewBox.
import type { CSSProperties } from 'react';

export type ForkVariant =
  | 'mark' // the whole fork in currentColor
  | 'left' // gate set left: left arm in currentColor, the rest dimmed
  | 'right' // gate set right
  | 'giant'; // hero background: flat, no dimming, scales to its box

export interface ForkMarkProps {
  size?: number | string;
  variant?: ForkVariant;
  /** Colour of the dimmed parts in left/right variants. */
  dimColor?: string;
  /** If given, the SVG is announced with this name; otherwise it is decorative. */
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export const FORK_PATHS = {
  stem: 'M12 22V14',
  left: 'M12 14C12 9 6 8 4 2',
  right: 'M12 14C12 9 18 8 20 2',
} as const;

export function ForkMark({ size = 24, variant = 'mark', dimColor, title, className, style }: ForkMarkProps) {
  const dim = dimColor ?? 'color-mix(in srgb, currentColor 32%, transparent)';
  const leftColor = variant === 'right' ? dim : 'currentColor';
  const rightColor = variant === 'left' ? dim : 'currentColor';
  const stemColor = 'currentColor';
  const a11y = title ? { role: 'img' as const, 'aria-label': title } : { 'aria-hidden': true as const };
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      strokeWidth={4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      focusable="false"
      {...a11y}
    >
      {title ? <title>{title}</title> : null}
      {/* Dimmed arm first so the highlighted arm overlaps it at the stem. */}
      {variant === 'right' ? (
        <>
          <path d={FORK_PATHS.left} stroke={leftColor} />
          <path d={FORK_PATHS.right} stroke={rightColor} />
        </>
      ) : (
        <>
          <path d={FORK_PATHS.right} stroke={rightColor} />
          <path d={FORK_PATHS.left} stroke={leftColor} />
        </>
      )}
      <path d={FORK_PATHS.stem} stroke={stemColor} />
    </svg>
  );
}

export default ForkMark;
