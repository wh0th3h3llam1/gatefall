'use client';
// Section entrances and rolling figures. Owner: Agent A. UI_SPEC §7, taste-skill motion §6/§10.
// reveal(root): every [data-reveal] inside root rises 16–24 px with opacity, once, when its top reaches 85%
// of the viewport. Stagger by --i (set from data-reveal order or explicitly). The CSS lives in motion.css;
// this only adds .is-in. Reduced motion: opacity only (motion.css). No IntersectionObserver → shown at once.
// rollFigures(root): [data-roll] figures roll their digits up once (the real value stays for screen readers).

export interface RevealOptions {
  /** Where in the viewport the element fires: 0.85 = when its top passes 85% down. */
  at?: number;
  /** Stagger children automatically by DOM order (sets --i). */
  stagger?: boolean;
}

export function reveal(root: ParentNode | null | undefined, opts: RevealOptions = {}): () => void {
  if (!root || typeof window === 'undefined') return () => {};
  const els = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (opts.stagger !== false)
    els.forEach((el, i) => el.style.getPropertyValue('--i') || el.style.setProperty('--i', String(Math.min(i, 3))));
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return () => {};
  }
  const at = opts.at ?? 0.85;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: `0px 0px -${Math.round((1 - at) * 100)}% 0px`, threshold: 0 },
  );
  els.forEach((el) => {
    // above the fold: never wait for scroll
    if (el.getBoundingClientRect().top < window.innerHeight * at) el.classList.add('is-in');
    else io.observe(el);
  });
  return () => io.disconnect();
}

export function rollFigures(root: ParentNode | null | undefined): () => void {
  if (!root || typeof window === 'undefined') return () => {};
  const els = Array.from(root.querySelectorAll<HTMLElement>('[data-roll]')).filter(
    (el) => !el.classList.contains('roll'),
  );
  els.forEach((el) => {
    const value = (el.textContent ?? '').trim();
    const said = Object.assign(document.createElement('span'), { className: 'sr-only', textContent: value });
    const shown = Object.assign(document.createElement('span'), { className: 'roll__digits' });
    shown.setAttribute('aria-hidden', 'true');
    let i = 0;
    for (const ch of value) {
      if (!/\d/.test(ch)) {
        shown.append(ch);
        continue;
      }
      const col = Object.assign(document.createElement('span'), { className: 'roll__col' });
      const strip = Object.assign(document.createElement('span'), { className: 'roll__strip' });
      strip.style.setProperty('--d', ch);
      strip.style.setProperty('--i', String(i++));
      for (let n = 0; n < 10; n++)
        strip.append(Object.assign(document.createElement('span'), { textContent: String(n) }));
      col.append(strip);
      shown.append(col);
    }
    el.classList.add('roll');
    el.replaceChildren(said, shown);
  });
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: '0px 0px -15% 0px' },
  );
  els.forEach((el) => io.observe(el));
  return () => io.disconnect();
}
