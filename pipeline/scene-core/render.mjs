#!/usr/bin/env node
/* Render scene-core deterministically: Playwright screenshots at native 320x180,
 * then ffmpeg nearest-neighbor upscale + x264 encode.
 *
 * Usage:
 *   node pipeline/scene-core/render.mjs --out out/scene-demo.mp4 --duration 12
 *
 * Options:
 *   --out <file>      output mp4 (default out/scene-demo.mp4)
 *   --duration <s>    length in seconds (default 12)
 *   --start <s>       first timestamp (default 0)
 *   --fps <n>         frame rate (default 24)
 *   --scale <n>       integer upscale for encode (default 6 -> 1920x1080)
 *   --html <file>     scene html (default index.html next to this file)
 *   --channel <name>  use an installed browser (chrome|msedge) instead of bundled chromium
 *   --keep-frames     keep the PNG sequence
 *   --no-contact      skip contact sheet
 */

import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const i = argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = argv[i + 1];
  if (!next || next.startsWith('--')) return true;
  return next;
}

const outFile = path.resolve(arg('out', path.join(REPO, 'out', 'scene-demo.mp4')));
const duration = Number(arg('duration', 12));
const start = Number(arg('start', 0));
const fps = Number(arg('fps', 24));
const scale = Math.max(1, Math.round(Number(arg('scale', 6))));
const html = path.resolve(arg('html', path.join(HERE, 'index.html')));
const channel = arg('channel', null);
const keepFrames = Boolean(arg('keep-frames', false));
const withContact = !arg('no-contact', false);

if (!Number.isFinite(duration) || duration <= 0) {
  console.error('error: --duration must be > 0');
  process.exit(2);
}
if (!fs.existsSync(html)) {
  console.error('error: html not found: ' + html);
  process.exit(2);
}

const total = Math.round(duration * fps);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'code-to-mv-'));
const framePath = (i) => path.join(tmp, `frame_${String(i).padStart(5, '0')}.png`);

const browser = await chromium.launch({
  channel: channel || undefined,
  args: ['--force-device-scale-factor=1', '--hide-scrollbars']
});
const page = await browser.newPage({
  viewport: { width: 400, height: 300 },
  deviceScaleFactor: 1
});

const url = pathToFileURL(html).href + '?export';
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.scene && typeof window.scene.renderAt === 'function', null, {
  timeout: 15000
});
await page.addStyleTag({
  content: '#scene{width:320px!important;height:180px!important}'
});

const canvas = page.locator('#scene');
const t0 = Date.now();

for (let i = 0; i < total; i++) {
  const t = start + i / fps;
  await page.evaluate((tt) => window.scene.renderAt(tt), t);
  await canvas.screenshot({ path: framePath(i) });
  if (i % Math.max(1, Math.round(fps)) === 0) {
    process.stdout.write(`\rframe ${i + 1}/${total}`);
  }
}
process.stdout.write(`\rframe ${total}/${total}\n`);
await browser.close();

const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`captured ${total} frames in ${elapsed}s -> ${tmp}`);

fs.mkdirSync(path.dirname(outFile), { recursive: true });

function hasFfmpeg() {
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return probe.status === 0;
}

if (!hasFfmpeg()) {
  console.warn('ffmpeg not found; frames kept. Encode later with:');
  console.warn(
    `  ffmpeg -y -framerate ${fps} -i "${path.join(tmp, 'frame_%05d.png')}" ` +
      `-vf "scale=iw*${scale}:ih*${scale}:flags=neighbor" -c:v libx264 -crf 15 ` +
      `-preset slow -tune animation -pix_fmt yuv420p -movflags +faststart "${outFile}"`
  );
  process.exit(0);
}

const vf = `scale=iw*${scale}:ih*${scale}:flags=neighbor`;
const enc = spawnSync(
  'ffmpeg',
  [
    '-y',
    '-framerate', String(fps),
    '-i', path.join(tmp, 'frame_%05d.png'),
    '-vf', vf,
    '-c:v', 'libx264',
    '-crf', '15',
    '-preset', 'slow',
    '-tune', 'animation',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outFile
  ],
  { stdio: 'inherit' }
);

if (enc.status !== 0) {
  console.error('ffmpeg encode failed');
  process.exit(1);
}

const size = fs.statSync(outFile).size;
console.log(`wrote ${outFile} (${(size / 1024 / 1024).toFixed(2)} MB, ${scale}x)`);

if (withContact) {
  const contact = path.join(path.dirname(outFile), 'contact.png');
  const tile = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-i', outFile,
      '-vf', `select=not(mod(n\\,${fps * 2})),scale=320:180:flags=neighbor,tile=5x6`,
      '-frames:v', '1',
      contact
    ],
    { stdio: 'inherit' }
  );
  if (tile.status === 0) console.log(`contact sheet: ${contact}`);
}

if (!keepFrames) {
  fs.rmSync(tmp, { recursive: true, force: true });
} else {
  console.log(`frames kept: ${tmp}`);
}
