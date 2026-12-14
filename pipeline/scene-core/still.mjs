#!/usr/bin/env node
/* Capture a single frame of a scene as a nearest-neighbour upscaled PNG.
 *
 * Usage:
 *   node pipeline/scene-core/still.mjs --t 4.5 --out site/assets/hero.png
 *   node pipeline/scene-core/still.mjs --t 7 --scale 4 --no-title --out poster.png
 *
 * Options:
 *   --t <s>        timestamp (default 0)
 *   --out <file>   output PNG (default out/still.png)
 *   --scale <n>    integer upscale (default 6)
 *   --no-title     omit the demo title (scene opts.title=false)
 *   --html <file>  scene html (default index.html next to this file)
 *   --channel <n>  installed browser: chrome | msedge
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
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

const t = Number(arg('t', 0));
const scale = Math.max(1, Math.round(Number(arg('scale', 6))));
const out = path.resolve(arg('out', path.join(REPO, 'out', 'still.png')));
const html = path.resolve(arg('html', path.join(HERE, 'index.html')));
const channel = arg('channel', null);
const showTitle = !arg('no-title', false);

if (!Number.isFinite(t)) {
  console.error('error: --t must be a number');
  process.exit(2);
}

async function launch() {
  const options = { args: ['--force-device-scale-factor=1', '--hide-scrollbars'] };
  if (channel) return chromium.launch({ ...options, channel });
  try {
    return await chromium.launch(options);
  } catch (first) {
    for (const name of ['chrome', 'msedge']) {
      try {
        return await chromium.launch({ ...options, channel: name });
      } catch {
        /* try next installed browser */
      }
    }
    throw first;
  }
}

const browser = await launch();
try {
  const page = await browser.newPage({
    viewport: { width: 400, height: 300 },
    deviceScaleFactor: 1
  });
  await page.goto(pathToFileURL(html).href + '?export', { waitUntil: 'load' });
  await page.waitForFunction(
    () => window.scene && typeof window.scene.renderAt === 'function',
    null,
    { timeout: 15000 }
  );

  const dataUrl = await page.evaluate(
    ({ time, factor, withTitle }) => {
      const src = document.getElementById('scene');
      window.scene.renderAt(time, { title: withTitle });
      const out = document.createElement('canvas');
      out.width = src.width * factor;
      out.height = src.height * factor;
      const ctx = out.getContext('2d', { alpha: false });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    },
    { time: t, factor: scale, withTitle: showTitle }
  );

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
  const size = fs.statSync(out).size;
  console.log(`wrote ${out} (${320 * scale}x${180 * scale}, ${(size / 1024).toFixed(0)} KB, t=${t})`);
} finally {
  await browser.close();
}
