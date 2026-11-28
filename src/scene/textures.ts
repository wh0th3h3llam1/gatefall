// Canvas-generated pattern textures (256 px). Owner: Agent A. Cached once per page.
// Marbles (bin ids are the contract's): "yellow" = solid orange · "white" = light with a dark equator band ·
// "red" = signal red with a light dot (UI_SPEC §3, M7 palette).
// Pattern + luminance keep them apart for red/green colour blindness. Bin plates carry the same patterns.
import { CanvasTexture, SRGBColorSpace, RepeatWrapping } from 'three';
import type { BinId } from '@/contracts/types';
import { COLORS } from './materials';

const cache = new Map<string, CanvasTexture>();

function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = RepeatWrapping;
  cache.set(key, t);
  return t;
}

/** Equirectangular marble skin, 256×128 (u wraps the sphere once). */
export function marbleTexture(kind: BinId): CanvasTexture {
  return make(`marble-${kind}`, 256, 128, (g) => {
    if (kind === 'yellow') {
      g.fillStyle = COLORS.accent;
      g.fillRect(0, 0, 256, 128);
    } else if (kind === 'white') {
      g.fillStyle = COLORS.enamelMarble;
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = COLORS.marbleInk;
      g.fillRect(0, 50, 256, 28); // equator band, ~22% of the height
    } else {
      g.fillStyle = COLORS.signal;
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = COLORS.enamelMarble;
      // two dots on opposite sides; at the equator the equirect stretch is ~1, so circles stay round
      for (const cx of [64, 192]) {
        g.beginPath();
        g.ellipse(cx, 64, 22, 22, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/** Bin front plate, 256×160. */
export function plateTexture(kind: BinId): CanvasTexture {
  return make(`plate-${kind}`, 256, 160, (g) => {
    if (kind === 'yellow') {
      g.fillStyle = COLORS.accent;
      g.fillRect(0, 0, 256, 160);
    } else if (kind === 'white') {
      g.fillStyle = COLORS.enamelMarble;
      g.fillRect(0, 0, 256, 160);
      g.fillStyle = COLORS.marbleInk;
      g.fillRect(0, 62, 256, 36);
    } else {
      g.fillStyle = COLORS.signal;
      g.fillRect(0, 0, 256, 160);
      g.fillStyle = COLORS.enamelMarble;
      g.beginPath();
      g.arc(128, 80, 34, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** The Fork glyph for a gate housing face: the active branch in light ink, the other one faint. 128 px. */
export function forkTexture(active: 'left' | 'right'): CanvasTexture {
  return make(`fork-${active}`, 128, 128, (g) => {
    g.fillStyle = COLORS.enamel;
    g.fillRect(0, 0, 128, 128);
    const k = 128 / 24;
    g.setTransform(k * 0.8, 0, 0, k * 0.8, 128 * 0.1, 128 * 0.1);
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const arm = (side: 'left' | 'right') => {
      g.beginPath();
      g.moveTo(12, 14);
      if (side === 'left') g.bezierCurveTo(12, 9, 6, 8, 4, 2);
      else g.bezierCurveTo(12, 9, 18, 8, 20, 2);
      g.stroke();
    };
    const idle = active === 'left' ? 'right' : 'left';
    g.strokeStyle = '#555b62';
    arm(idle);
    g.strokeStyle = COLORS.ink;
    arm(active);
    g.beginPath();
    g.moveTo(12, 22);
    g.lineTo(12, 14);
    g.stroke();
  });
}
