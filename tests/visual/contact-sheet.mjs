#!/usr/bin/env node
// Contact sheet from a recorded video: N evenly spaced frames tiled into one PNG. Owner: Agent E.
//
//   node tests/visual/contact-sheet.mjs <video.webm> [out.png] [--frames 6] [--cols 3] [--width 480]
//   node tests/visual/contact-sheet.mjs --all test-results [--out docs/qa/round-1/motion]
//
// Uses `ffmpeg`/`ffprobe` from PATH, or FFMPEG / FFPROBE env vars. Prints frame times so the
// REPORT can cite them. Exit code 2 if ffmpeg is missing.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const frames = Number(opt('frames', 6));
const cols = Number(opt('cols', 3));
const width = Number(opt('width', 480));
const outDir = opt('out', null);
const all = opt('all', null);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';

function have(bin) {
  try {
    execFileSync(bin, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function duration(video) {
  const s = execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], {
    encoding: 'utf8',
  }).trim();
  const d = Number(s);
  if (Number.isFinite(d) && d > 0) return d;
  // WebM from Playwright sometimes lacks a duration header: count packets instead.
  const pk = execFileSync(
    FFPROBE,
    ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets,r_frame_rate', '-of', 'csv=p=0', video],
    { encoding: 'utf8' },
  ).trim();
  const [rate, packets] = pk.split(',');
  const [num, den] = rate.split('/').map(Number);
  return Number(packets) / (num / (den || 1));
}

function sheet(video, out) {
  const d = duration(video);
  // Frames at the centres of N equal slices, so the first and last are not black/blank.
  const times = Array.from({ length: frames }, (_, i) => ((i + 0.5) * d) / frames);
  const rows = Math.ceil(frames / cols);
  // One input per frame (fast seek), then scale each and tile them with xstack.
  const inputs = times.flatMap((t) => ['-ss', t.toFixed(3), '-i', video]);
  const scaled = times.map((_, i) => `[${i}:v]scale=${width}:-2,setsar=1[v${i}]`).join(';');
  const sum = (term, n) => (n === 0 ? '0' : Array.from({ length: n }, () => term).join('+'));
  const layout = times.map((_, i) => `${sum('w0', i % cols)}_${sum('h0', Math.floor(i / cols))}`).join('|');
  const filter = `${scaled};${times.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${frames}:layout=${layout}:fill=black[out]`;
  mkdirSync(path.dirname(out), { recursive: true });
  execFileSync(FFMPEG, ['-v', 'error', '-y', ...inputs, '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', out], {
    stdio: 'inherit',
  });
  console.log(`${out}  (${frames} frames from ${d.toFixed(2)} s: ${times.map((t) => t.toFixed(2)).join(', ')}; ${cols}×${rows})`);
}

if (!have(FFMPEG) || !have(FFPROBE)) {
  console.error('ffmpeg/ffprobe not found. Install it or set FFMPEG and FFPROBE. Fallback: tests/support/frames.ts (screenshot frames).');
  process.exit(2);
}

if (all) {
  const videos = [];
  const walk = (dir) => {
    for (const n of readdirSync(dir)) {
      const p = path.join(dir, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(webm|mp4)$/.test(n)) videos.push(p);
    }
  };
  walk(all);
  if (!videos.length) console.error(`No videos under ${all}`);
  for (const v of videos) {
    const name = `${path.basename(path.dirname(v))}-${path.basename(v, path.extname(v))}-sheet.png`;
    sheet(v, path.join(outDir ?? path.dirname(v), name));
  }
} else {
  const [video, out] = args;
  if (!video || !existsSync(video)) {
    console.error('usage: node tests/visual/contact-sheet.mjs <video.webm> [out.png] [--frames 6] [--cols 3]');
    process.exit(1);
  }
  sheet(video, out ?? video.replace(/\.(webm|mp4)$/, '-sheet.png'));
}
