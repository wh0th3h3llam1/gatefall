// Motion tokens in JS. Mirrors src/styles/tokens.css. Owner: Agent A.
export const EASE = {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  expo: 'cubic-bezier(0.16, 1, 0.3, 1)',
  inOut: 'cubic-bezier(0.76, 0, 0.24, 1)',
  exit: 'cubic-bezier(0.55, 0.055, 0.675, 0.19)',
} as const;

/** GSAP equivalents (named eases closest to the CSS curves). */
export const GSAP_EASE = {
  out: 'quint.out',
  expo: 'expo.out',
  inOut: 'quart.inOut',
  exit: 'power2.in',
} as const;

export const DUR = {
  press: 140,
  hover: 180,
  ui: 240,
  reveal: 800,
  open: 1200,
  ink: 300,
  cut: 200,
  staggerLine: 90,
  staggerItem: 70,
} as const;

/** Story scrub smoothing (seconds), UI_SPEC §7. */
export const SCRUB = 0.8;
/** Lenis lerp, UI_SPEC §7. */
export const LENIS_LERP = 0.12;
