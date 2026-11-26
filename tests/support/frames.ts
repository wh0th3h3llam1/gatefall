// Motion-proof helpers: frame capture, frame difference and contact sheets. Owner: Agent E.
// No extra dependencies: images are decoded and diffed in a browser canvas, and the contact sheet
// is an HTML grid screenshotted by Playwright. For recorded videos use tests/visual/contact-sheet.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Browser, Page } from '@playwright/test';

export const ROOT = path.resolve(__dirname, '..', '..');

/** Where screenshots go: docs/qa/round-N/ when GF_QA_ROUND=N, else test-results/visual (gitignored). */
export function shotDir(...sub: string[]): string {
  const base = process.env.GF_QA_ROUND
    ? path.join(ROOT, 'docs', 'qa', `round-${process.env.GF_QA_ROUND}`)
    : path.join(ROOT, 'test-results', 'visual');
  const dir = path.join(base, ...sub);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export interface Frame {
  label: string;
  png: Buffer;
  atMs: number;
}

/**
 * Takes `count` viewport screenshots while `drive(i)` runs between them.
 * `drive` gets the frame index and should advance the thing being filmed (scroll, play, ship).
 */
export async function captureFrames(
  page: Page,
  count: number,
  drive: (i: number) => Promise<void>,
  label = 'f',
): Promise<Frame[]> {
  const frames: Frame[] = [];
  const t0 = Date.now();
  for (let i = 0; i < count; i++) {
    if (i > 0) await drive(i);
    frames.push({ label: `${label}${i + 1}`, png: await page.screenshot({ animations: 'allow' }), atMs: Date.now() - t0 });
  }
  return frames;
}

/**
 * Mean absolute RGB difference (0..255) between consecutive frames, computed on a 160 px wide
 * downscale. ~0 means nothing moved. Uses a scratch page from `browser`.
 */
export async function frameDiffs(browser: Browser, frames: Frame[]): Promise<number[]> {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async (b64s: string[]) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = `data:image/png;base64,${src}`;
        });
      const W = 160;
      const pixels: Uint8ClampedArray[] = [];
      for (const s of b64s) {
        const img = await load(s);
        const H = Math.max(1, Math.round((img.height / img.width) * W));
        const c = new OffscreenCanvas(W, H);
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, W, H);
        pixels.push(ctx.getImageData(0, 0, W, H).data);
      }
      const out: number[] = [];
      for (let i = 1; i < pixels.length; i++) {
        const a = pixels[i - 1];
        const b = pixels[i];
        const n = Math.min(a.length, b.length);
        let sum = 0;
        let px = 0;
        for (let j = 0; j < n; j += 4) {
          sum += Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]);
          px++;
        }
        out.push(sum / (px * 3));
      }
      return out;
    }, frames.map((f) => f.png.toString('base64')));
  } finally {
    await page.close();
  }
}

/** Writes each frame and a 3-column contact sheet (with labels and diffs) to `dir/name*.png`. */
export async function writeContactSheet(
  browser: Browser,
  frames: Frame[],
  dir: string,
  name: string,
  diffs?: number[],
): Promise<string> {
  mkdirSync(dir, { recursive: true });
  frames.forEach((f) => writeFileSync(path.join(dir, `${name}-${f.label}.png`), f.png));
  const cols = 3;
  const cellW = 480;
  const cells = frames
    .map((f, i) => {
      const d = i > 0 && diffs ? ` · Δ ${diffs[i - 1].toFixed(2)}` : '';
      return `<figure><img src="data:image/png;base64,${f.png.toString('base64')}"><figcaption>${f.label} · ${(f.atMs / 1000).toFixed(1)} s${d}</figcaption></figure>`;
    })
    .join('');
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#111;color:#eee;font:13px/1.3 system-ui,sans-serif}
    h1{font-size:14px;margin:12px}
    .g{display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:8px;padding:0 12px 12px}
    figure{margin:0} img{width:${cellW}px;display:block} figcaption{padding:4px 0}
  </style><h1>${name} — ${frames.length} frames</h1><div class="g">${cells}</div>`;
  const page = await browser.newPage({ viewport: { width: cols * cellW + (cols - 1) * 8 + 24, height: 400 } });
  try {
    await page.setContent(html);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    const out = path.join(dir, `${name}-contact-sheet.png`);
    await page.screenshot({ path: out, fullPage: true });
    return out;
  } finally {
    await page.close();
  }
}
