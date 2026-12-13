#!/usr/bin/env node
/* scene-core QA: determinism, palette discipline, timing, unseeded randomness.
 *
 *   node pipeline/scene-core/check.mjs [--channel chrome]
 *
 * No ffmpeg required. Exits non-zero on failure.
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const channel = (() => {
  const i = argv.indexOf('--channel');
  return i === -1 ? null : argv[i + 1] || null;
})();

const checks = [];
function record(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`[${ok ? 'OK  ' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function launchBrowser() {
  const options = { args: ['--force-device-scale-factor=1'] };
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
    console.error('hint: run `npx playwright install chromium` or pass --channel chrome');
    throw first;
  }
}

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(HERE, 'index.html')).href + '?export', {
  waitUntil: 'load'
});
await page.waitForFunction(() => window.scene && typeof window.scene.renderAt === 'function', null, {
  timeout: 15000
});

const size = await page.evaluate(() => {
  const c = document.getElementById('scene');
  return { w: c.width, h: c.height };
});
record('canvas size', size.w === 320 && size.h === 180, `${size.w}x${size.h}`);

const det = await page.evaluate(() => {
  const c = document.getElementById('scene');
  const ctx = c.getContext('2d');
  window.scene.renderAt(2.345);
  const a = c.toDataURL('image/png');
  window.scene.renderAt(2.345);
  const b = c.toDataURL('image/png');
  window.scene.renderAt(0.0);
  window.scene.renderAt(2.345);
  const d = c.toDataURL('image/png');
  return { same: a === b && b === d };
});
record('determinism', det.same, 't=2.345 rendered 3x');

const palette = await page.evaluate(() => {
  const c = document.getElementById('scene');
  const ctx = c.getContext('2d');
  const allowed = new Set(
    Object.values(window.scene.palette)
      .flat()
      .map((h) => h.toUpperCase())
  );
  const times = [0, 1.7, 4.2, 7.9, 11.6];
  const outside = new Set();
  let maxUnique = 0;
  let alphaOk = true;
  for (const t of times) {
    window.scene.renderAt(t, { light: false });
    const d = ctx.getImageData(0, 0, 320, 180).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] !== 255) alphaOk = false;
      const hex =
        '#' +
        [d[i], d[i + 1], d[i + 2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase();
      seen.add(hex);
      if (!allowed.has(hex)) outside.add(hex);
    }
    maxUnique = Math.max(maxUnique, seen.size);
  }
  return { maxUnique, outside: [...outside], allowed: allowed.size, alphaOk };
});
record(
  'palette discipline',
  palette.outside.length === 0 && palette.maxUnique <= palette.allowed,
  `${palette.maxUnique} unique / ${palette.allowed} allowed, ${palette.outside.length} outside`
);
record('opaque output', palette.alphaOk, 'alpha == 255');

const timing = await page.evaluate(() => {
  const samples = [];
  for (let i = 0; i < 30; i++) {
    const t = (i * 0.37) % 12;
    const t0 = performance.now();
    window.scene.renderAt(t);
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  return {
    avg: samples.reduce((a, b) => a + b, 0) / samples.length,
    max: samples[samples.length - 1]
  };
});
record(
  'frame time',
  timing.avg <= 33 && timing.max <= 120,
  `avg ${timing.avg.toFixed(1)}ms, max ${timing.max.toFixed(1)}ms`
);

const sceneSource = fs.readFileSync(path.join(HERE, 'scene.js'), 'utf8');
const exportSource = fs.readFileSync(path.join(HERE, 'export.js'), 'utf8');
const offenders = [];
for (const [name, src] of [
  ['scene.js', sceneSource],
  ['export.js', exportSource]
]) {
  if (/Math\.random\s*\(/.test(src)) offenders.push(name + ':Math.random');
  if (/Date\.now\s*\(/.test(src)) offenders.push(name + ':Date.now');
}
record('unseeded randomness', offenders.length === 0, offenders.join(', ') || 'none');

await browser.close();

const failed = checks.filter((c) => !c.ok);
console.log(failed.length ? `\ncheck FAILED (${failed.length})` : '\ncheck OK');
console.log('note: spill/seam checks apply to shot scenes, not this full-frame demo.');
process.exit(failed.length ? 1 : 0);
