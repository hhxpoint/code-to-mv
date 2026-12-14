#!/usr/bin/env node
/* Contact sheet + per-frame diagnostics for one scene html.
 *
 * Usage:
 *   node projects/brightest-star/tools/contact.mjs \
 *     --html projects/brightest-star/scene/index.html \
 *     --shots --frac 0.5 --cols 4 --scale 2 --out out/sheet-a.png
 *   node ... --times 0.5,4.4,12 --out out/sheet-b.png
 *   node ... --shots --report out/report.json
 *
 * Options:
 *   --html <file>     scene html (default scene/index.html of this project)
 *   --shots           one frame per storyboard shot (uses window.MV.shots)
 *   --from/--to <id>  restrict --shots to a shot-id range (inclusive, prefix match ok)
 *   --frac <0..1>     where inside each shot to sample (default 0.5)
 *   --times a,b,c     explicit timestamps instead of --shots
 *   --cols <n>        cells per row (default 4)
 *   --scale <n>       integer cell upscale (default 2)
 *   --out <png>       contact sheet path
 *   --report <json>   write per-frame diagnostics (colours, palette purity, frame ms)
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const argv = process.argv.slice(2);

function arg(name, fallback) {
  const i = argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = argv[i + 1];
  if (!next || next.startsWith('--')) return true;
  return next;
}

const html = path.resolve(arg('html', path.join(PROJ, 'scene', 'index.html')));
const cols = Math.max(1, Math.round(Number(arg('cols', 4))));
const scale = Math.max(1, Math.round(Number(arg('scale', 2))));
const frac = Number(arg('frac', 0.5));
const outArg = arg('out', null);
const reportArg = arg('report', null);
const fromId = arg('from', null);
const toId = arg('to', null);

async function launch() {
  const options = { args: ['--force-device-scale-factor=1', '--hide-scrollbars'] };
  try {
    return await chromium.launch(options);
  } catch (first) {
    for (const name of ['chrome', 'msedge']) {
      try {
        return await chromium.launch({ ...options, channel: name });
      } catch {
        /* next */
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
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[page] ' + m.text());
  });
  page.on('pageerror', (e) => console.error('[pageerror] ' + e.message));
  await page.goto(pathToFileURL(html).href + '?export', { waitUntil: 'load' });
  await page.waitForFunction(
    () => window.scene && typeof window.scene.renderAt === 'function',
    null,
    { timeout: 20000 }
  );

  const meta = await page.evaluate(() => ({
    W: window.scene.W,
    H: window.scene.H,
    duration: window.scene.duration,
    shots: window.scene.shots.map((s) => ({ id: s.id, start: s.start, end: s.end, scene: s.scene })),
    palette: window.MV.palette
  }));

  let cells = [];
  if (arg('times', null)) {
    for (const tok of String(arg('times')).split(',')) {
      const t = Number(tok);
      if (Number.isFinite(t)) cells.push({ id: 't', t });
    }
  } else {
    let list = meta.shots;
    if (fromId) {
      const i = list.findIndex((s) => s.id === fromId || s.id.startsWith(fromId));
      if (i >= 0) list = list.slice(i);
    }
    if (toId) {
      const i = list.findIndex((s) => s.id === toId || s.id.startsWith(toId));
      if (i >= 0) list = list.slice(0, i + 1);
    }
    for (const s of list) {
      cells.push({ id: s.id, scene: s.scene, t: s.start + (s.end - s.start) * frac });
    }
  }
  if (!cells.length) {
    console.error('no frames requested');
    process.exit(2);
  }

  const frames = await page.evaluate(
    ({ cells, scale, cols, W, H, palette }) => {
      const src = document.getElementById('scene');
      const pad = 4;
      const label = 12;
      const cw = W * scale;
      const ch = H * scale;
      const rows = Math.ceil(cells.length / cols);
      const sheet = document.createElement('canvas');
      sheet.width = cols * (cw + pad) + pad;
      sheet.height = rows * (ch + label + pad) + pad;
      const sctx = sheet.getContext('2d', { alpha: false });
      sctx.fillStyle = '#15171c';
      sctx.fillRect(0, 0, sheet.width, sheet.height);
      sctx.imageSmoothingEnabled = false;
      sctx.font = '10px ui-monospace, Consolas, monospace';
      sctx.textBaseline = 'top';

      const pal = new Set();
      for (const ramp of Object.values(palette)) {
        if (!Array.isArray(ramp)) continue;
        for (const c of ramp) pal.add(c.toLowerCase());
      }

      function countColors() {
        const ctx = src.getContext('2d');
        const d = ctx.getImageData(0, 0, W, H).data;
        const set = new Set();
        let off = 0;
        for (let i = 0; i < d.length; i += 4) {
          const hex =
            '#' +
            [d[i], d[i + 1], d[i + 2]]
              .map((v) => v.toString(16).padStart(2, '0'))
              .join('');
          set.add(hex);
          if (!pal.has(hex)) off++;
        }
        return { colors: set.size, offPalette: off };
      }

      const out = [];
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const t0 = performance.now();
        window.scene.renderAt(cell.t);
        const ms = performance.now() - t0;
        const lit = countColors();
        window.scene.renderAt(cell.t, { light: false });
        const base = countColors();

        const cx = pad + (i % cols) * (cw + pad);
        const cy = pad + Math.floor(i / cols) * (ch + label + pad);
        sctx.fillStyle = '#c9d1e3';
        sctx.fillText(
          (cell.id || 't') + '  t=' + cell.t.toFixed(2) + '  ' + (cell.scene || ''),
          cx,
          cy
        );
        sctx.drawImage(src, cx, cy + label, cw, ch);
        out.push({
          id: cell.id,
          scene: cell.scene,
          t: Number(cell.t.toFixed(3)),
          ms: Number(ms.toFixed(1)),
          colorsLit: lit.colors,
          colorsBase: base.colors,
          offPaletteBase: base.offPalette
        });
      }
      return { sheet: sheet.toDataURL('image/png'), stats: out, w: sheet.width, h: sheet.height };
    },
    { cells, scale, cols, W: meta.W, H: meta.H, palette: meta.palette }
  );

  if (outArg) {
    const out = path.resolve(outArg);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(frames.sheet.split(',')[1], 'base64'));
    console.log(`wrote ${out} (${frames.w}x${frames.h}, ${cells.length} cells)`);
  }
  if (reportArg) {
    const rep = path.resolve(reportArg);
    fs.mkdirSync(path.dirname(rep), { recursive: true });
    fs.writeFileSync(rep, JSON.stringify(frames.stats, null, 2) + '\n');
    console.log(`wrote ${rep}`);
  }
  for (const s of frames.stats) {
    console.log(
      `${String(s.id).padEnd(12)} t=${String(s.t).padEnd(8)} ${String(s.scene || '').padEnd(10)} ` +
        `base=${String(s.colorsBase).padStart(3)} lit=${String(s.colorsLit).padStart(3)} ` +
        `off=${String(s.offPaletteBase).padStart(5)} ${s.ms}ms`
    );
  }
} finally {
  await browser.close();
}
