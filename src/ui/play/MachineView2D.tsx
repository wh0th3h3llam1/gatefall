'use client';

// Canvas-2D view of the machine, drawn from src/game/layout.ts and the engine snapshot.
// It makes /play playable on its own until Agent A's <Stage/> lands, and stays as the
// no-WebGL fallback. Drawing happens in the frame loop, never through React state.
import { useEffect, useRef } from 'react';
import type { BinId } from '../../contracts/types';
import type { Engine } from '../../game/engine';
import { BIN_MOUTHS, BIN_SIZE, BOUNDS, GATE_BLADE, HOPPER, MARBLE_R, NODES, SEGMENTS, type Vec3 } from '../../game/layout';
import { onFrame } from '../../game/loop';

const C = {
  rail: '#2f5d47',
  railHi: '#4b7a63',
  brass: '#b08d57',
  enamel: '#f2f0ea',
  ink: '#0d2a1c',
  yellow: '#f6e016',
  red: '#e5482d',
  white: '#f2f0ea',
};
const MARBLE_FILL = [C.yellow, C.white, C.red];
const BIN_ORDER: BinId[] = ['yellow', 'white', 'red'];

export interface MachineView2DProps {
  engine: Engine;
  /** where the machine sits: centred, or in the right 60% (end screen) */
  focus?: 'center' | 'right';
  /** px kept clear at the top and bottom for the HUD and gate buttons */
  insetTop?: number;
  insetBottom?: number;
  className?: string;
}

export function MachineView2D({ engine, focus = 'center', insetTop = 96, insetBottom = 170, className }: MachineView2DProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const opts = useRef({ focus, insetTop, insetBottom });
  useEffect(() => {
    opts.current = { focus, insetTop, insetBottom };
  }, [focus, insetTop, insetBottom]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const family = getComputedStyle(canvas).fontFamily || 'system-ui, sans-serif';
    const trail: number[] = [];
    let trailView = '';
    let trailLoop = 0;

    const draw = (e: Engine) => {
      const { focus: f, insetTop: top, insetBottom: bottom } = opts.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const areaX = f === 'right' && w >= 900 ? w * 0.4 : 0;
      const areaW = w - areaX;
      // phones: on the end screen the card covers the lower half, so the machine moves up
      const bot = f === 'right' && w < 900 ? Math.max(bottom, h * 0.52) : bottom;
      const areaH = Math.max(120, h - top - bot);
      const bw = BOUNDS.maxX - BOUNDS.minX;
      const bh = BOUNDS.maxY - BOUNDS.minY;
      const scale = Math.min((areaW * 0.86) / bw, areaH / bh);
      const ox = areaX + areaW / 2 - ((BOUNDS.minX + BOUNDS.maxX) / 2) * scale;
      const oy = top + areaH / 2 + ((BOUNDS.minY + BOUNDS.maxY) / 2) * scale;
      const X = (x: number) => ox + x * scale;
      const Y = (y: number) => oy - y * scale;
      const r = MARBLE_R * scale;

      // tracks: a wide rail bed with a lighter centre line
      const path = (pts: readonly Vec3[]) => {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
      };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const seg of Object.values(SEGMENTS)) {
        path(seg);
        ctx.strokeStyle = C.rail;
        ctx.lineWidth = r * 2.6;
        ctx.stroke();
        path(seg);
        ctx.strokeStyle = C.railHi;
        ctx.lineWidth = Math.max(1.5, r * 0.25);
        ctx.stroke();
      }

      // hopper
      const hx = X(HOPPER.center[0]);
      const hy = Y(HOPPER.center[1]);
      const hr = HOPPER.radius * scale;
      const hh = HOPPER.height * scale;
      ctx.beginPath();
      ctx.moveTo(hx - hr, hy - hh / 2);
      ctx.lineTo(hx + hr, hy - hh / 2);
      ctx.lineTo(hx + r * 1.4, hy + hh / 2);
      ctx.lineTo(hx - r * 1.4, hy + hh / 2);
      ctx.closePath();
      ctx.fillStyle = C.enamel;
      ctx.fill();
      ctx.fillStyle = C.brass;
      ctx.fillRect(hx - hr - 3, hy - hh / 2 - 4, hr * 2 + 6, 6);

      // bins with their patterned front plates
      const snap = e.snapshot;
      BIN_ORDER.forEach((bin, i) => {
        const m = BIN_MOUTHS[bin];
        const bwPx = BIN_SIZE.width * scale;
        const bhPx = BIN_SIZE.height * scale;
        const x0 = X(m[0]) - bwPx / 2;
        const y0 = Y(m[1]) - r * 0.4;
        const flash = snap.flash[bin] ?? 0;
        ctx.fillStyle = flash > 0 ? C.red : C.enamel;
        ctx.fillRect(x0 - 3, y0 - 3, bwPx + 6, bhPx + 6);
        ctx.fillStyle = MARBLE_FILL[i];
        ctx.fillRect(x0, y0, bwPx, bhPx);
        if (bin === 'white') {
          ctx.fillStyle = C.ink;
          ctx.fillRect(x0, y0 + bhPx * 0.42, bwPx, bhPx * 0.16);
        }
        if (bin === 'red') {
          ctx.fillStyle = C.white;
          ctx.beginPath();
          ctx.arc(x0 + bwPx / 2, y0 + bhPx / 2, bhPx * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // gates: a brass blade that swings between the two branch directions
      const drawGate = (pivot: Vec3, left: Vec3, right: Vec3, k: number, label: string) => {
        const px = X(pivot[0]);
        const py = Y(pivot[1]);
        const aL = Math.atan2(Y(left[1]) - py, X(left[0]) - px);
        const aR = Math.atan2(Y(right[1]) - py, X(right[0]) - px);
        // the blade covers the branch that is closed: left-open ⇒ blade lies toward the right branch
        const a = aR + (aL - aR) * k;
        const len = GATE_BLADE.length * scale;
        ctx.strokeStyle = C.brass;
        ctx.lineWidth = Math.max(4, r * 0.7);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        ctx.stroke();
        ctx.fillStyle = C.yellow;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(6, r * 0.75), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.enamel;
        ctx.font = `600 ${Math.round(Math.max(12, r * 1.3))}px ${family}`;
        ctx.textAlign = 'center';
        ctx.fillText(label, px - r * 3.2, py + r * 0.45);
      };
      drawGate(NODES.gateA, SEGMENTS.aLeft[1], SEGMENTS.aRight[1], snap.gateAnim.A, 'A');
      drawGate(NODES.gateB, SEGMENTS.bLeft[1], SEGMENTS.bRight[1], snap.gateAnim.B, 'B');

      // replay trail (near-miss arm): the marble's path in yellow
      if (e.view === 'replay' && snap.count > 0) {
        const loop = e.replayState?.loop ?? 0;
        if (trailView !== 'replay' || loop !== trailLoop) trail.length = 0;
        trailLoop = loop;
        trail.push(snap.pos[0], snap.pos[1]);
        if (trail.length > 240) trail.splice(0, 2);
        ctx.strokeStyle = C.yellow;
        ctx.lineWidth = Math.max(2, r * 0.35);
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        for (let i = 0; i < trail.length; i += 2) {
          const tx = X(trail[i]);
          const ty = Y(trail[i + 1]);
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.view !== 'replay') trail.length = 0;
      trailView = e.view;

      // marbles: yellow solid, white with an ink equator band, red with a white dot
      for (let i = 0; i < snap.count; i++) {
        const mx = X(snap.pos[i * 3]);
        const my = Y(snap.pos[i * 3 + 1]);
        const c = snap.color[i];
        ctx.fillStyle = MARBLE_FILL[c];
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
        if (c === 1) {
          ctx.save();
          ctx.clip();
          ctx.fillStyle = C.ink;
          ctx.fillRect(mx - r, my - r * 0.22, r * 2, r * 0.44);
          ctx.restore();
        } else if (c === 2) {
          ctx.fillStyle = C.white;
          ctx.beginPath();
          ctx.arc(mx, my, r * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    draw(engine);
    const off = onFrame(draw);
    return () => {
      off();
      ro.disconnect();
    };
  }, [engine]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
