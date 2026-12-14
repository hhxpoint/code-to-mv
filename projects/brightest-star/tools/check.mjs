#!/usr/bin/env node
/* 项目级自检：确定性 / 镜头覆盖 / 切点对拍 / 调色板纪律 / 歌词同步。
 *
 *   node projects/brightest-star/tools/check.mjs
 *
 * pipeline/scene-core/check.mjs 写死了 demo 场景，这一份按本项目的 scene/index.html 走。
 * 退出码：0 = 全通过，1 = 有 FAIL。
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const HTML = path.join(PROJ, 'scene', 'index.html');
const FRAME = 1 / 24;
const CUT_TOL_MS = 41.7;

const fails = [];
const warns = [];
function fail(msg) {
  fails.push(msg);
  console.log('  FAIL  ' + msg);
}
function warn(msg) {
  warns.push(msg);
  console.log('  warn  ' + msg);
}

/* ---- 静态检查：场景源码里不许出现随机/时钟 ---- */
console.log('[1/5] 源码静态检查');
for (const f of ['lib.js', 'sprites.js', 'kit.js', 'shots.js', 'main.js']) {
  const src = fs
    .readFileSync(path.join(PROJ, 'scene', f), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  for (const bad of ['Math.random', 'Date.now', 'performance.now', 'new Date']) {
    if (src.includes(bad)) fail(`${f} 里出现了 ${bad}`);
  }
}
if (!fails.length) console.log('  ok    没有 Math.random / Date.now / performance.now');

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(pathToFileURL(HTML).href + '?export', { waitUntil: 'load' });
  await page.waitForFunction(() => window.scene && window.scene.renderAt, null, { timeout: 20000 });

  const meta = await page.evaluate(() => ({
    W: window.scene.W,
    H: window.scene.H,
    duration: window.scene.duration,
    shots: window.scene.shots,
    beats: window.MV.beats,
    downbeats: window.MV.downbeats,
    lyrics: window.MV.lyrics,
    palette: window.MV.palette
  }));

  /* ---- 镜头表：无缝、无重叠、覆盖全曲 ---- */
  console.log('[2/5] 镜头表');
  const shots = meta.shots;
  if (Math.abs(shots[0].start) > 1e-6) fail(`第一个镜头没有从 0 开始（${shots[0].start}）`);
  if (Math.abs(shots[shots.length - 1].end - meta.duration) > 0.01) {
    fail(`最后一个镜头没有结束在曲长上（${shots[shots.length - 1].end} vs ${meta.duration}）`);
  }
  for (let i = 1; i < shots.length; i++) {
    const gap = shots[i].start - shots[i - 1].end;
    if (Math.abs(gap) > 1e-6) fail(`${shots[i - 1].id} → ${shots[i].id} 之间有 ${gap.toFixed(4)}s 的${gap > 0 ? '空档' : '重叠'}`);
  }
  console.log(`  ok    ${shots.length} 个镜头，覆盖 0 – ${meta.duration}s`);

  /* ---- 切点对拍 ---- */
  console.log('[3/5] 切点对拍（容差 ' + CUT_TOL_MS + 'ms）');
  const nearest = (arr, t) => {
    let best = Infinity;
    for (const b of arr) if (Math.abs(b - t) < Math.abs(best - t)) best = b;
    return best;
  };
  let worst = 0;
  for (let i = 1; i < shots.length; i++) {
    const s = shots[i];
    const b = nearest(meta.beats, s.start);
    const d = nearest(meta.downbeats, s.start);
    const drift = Math.min(Math.abs(b - s.start), Math.abs(d - s.start)) * 1000;
    worst = Math.max(worst, drift);
    if (drift > CUT_TOL_MS) fail(`${s.id} 切点 ${s.start}s 离最近的拍点 ${drift.toFixed(1)}ms`);
    if (Math.abs(d - s.start) > 1e-6 && Math.abs(b - s.start) > 1e-6) {
      warn(`${s.id} 切点落在拍上但不在 downbeat 上（${s.start}s）`);
    }
  }
  console.log(`  ok    最大切点漂移 ${worst.toFixed(2)}ms`);

  /* ---- 确定性 + 调色板 ---- */
  console.log('[4/5] 确定性 & 调色板');
  const times = [];
  for (const s of shots) {
    times.push(s.start + 2 * FRAME, (s.start + s.end) / 2, s.end - 2 * FRAME);
  }
  // 再加一遍全曲每 0.5s 的采样：任何一个"没铺满"的像素都会在正序/倒序两遍里露出差别
  const dense = [];
  for (let t = 0.25; t < meta.duration; t += 0.5) dense.push(t);
  const res = await page.evaluate(
    ({ times, dense, W, H, palette }) => {
      const src = document.getElementById('scene');
      const ctx = src.getContext('2d');
      const pal = new Set();
      for (const ramp of Object.values(palette)) {
        if (!Array.isArray(ramp)) continue;
        for (const c of ramp) pal.add(c.toLowerCase());
      }
      function hash() {
        const d = ctx.getImageData(0, 0, W, H).data;
        let h = 2166136261;
        for (let i = 0; i < d.length; i++) {
          h ^= d[i];
          h = Math.imul(h, 16777619);
        }
        return h >>> 0;
      }
      function scan() {
        const d = ctx.getImageData(0, 0, W, H).data;
        const set = new Set();
        let off = 0;
        for (let i = 0; i < d.length; i += 4) {
          const hex = '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
          set.add(hex);
          if (!pal.has(hex)) off++;
        }
        return { colors: set.size, off };
      }
      const all = times.concat(dense);
      const forward = all.map((t) => {
        window.scene.renderAt(t);
        return hash();
      });
      const backward = [];
      for (let i = all.length - 1; i >= 0; i--) {
        window.scene.renderAt(all[i]);
        backward[i] = hash();
      }
      const stats = times.map((t) => {
        window.scene.renderAt(t);
        const lit = scan();
        window.scene.renderAt(t, { light: false });
        const base = scan();
        return { t, lit: lit.colors, base: base.colors, off: base.off };
      });
      return { all, forward, backward, stats };
    },
    { times, dense, W: meta.W, H: meta.H, palette: meta.palette }
  );

  let nonDet = 0;
  for (let i = 0; i < res.all.length; i++) {
    if (res.forward[i] !== res.backward[i]) {
      nonDet++;
      if (nonDet <= 12) fail(`t=${res.all[i].toFixed(3)} 正序和倒序渲染结果不一致（帧间有状态 / 画面没铺满）`);
    }
  }
  if (nonDet > 12) fail(`……共 ${nonDet} 个采样帧不一致`);
  if (!nonDet) console.log(`  ok    ${res.all.length} 个采样帧，正序/倒序完全一致`);

  let offTotal = 0;
  let maxBase = 0;
  let maxLit = 0;
  for (const s of res.stats) {
    offTotal += s.off;
    maxBase = Math.max(maxBase, s.base);
    maxLit = Math.max(maxLit, s.lit);
    if (s.off > 0) fail(`t=${s.t.toFixed(3)} 有 ${s.off} 个 off-palette 像素`);
  }
  if (!offTotal) console.log(`  ok    off-palette = 0；单帧底色最多 ${maxBase} 色（含光 ${maxLit} 色）`);
  if (maxBase > 32) warn(`单帧底色 ${maxBase} 色，超过调色板 32 色`);

  /* ---- 歌词 ---- */
  console.log('[5/5] 歌词');
  const lines = meta.lyrics.filter((l) => l.text);
  let maxW = 0;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (i && ln.start < lines[i - 1].start) fail(`歌词第 ${i} 行开始时间倒退`);
    if (ln.end <= ln.start) fail(`歌词「${ln.text}」时长为 0`);
    if (ln.start < 0 || ln.end > meta.duration + 0.05) fail(`歌词「${ln.text}」超出曲长`);
    const w = await page.evaluate((text) => window.MVLib.textWidth(text), ln.text);
    maxW = Math.max(maxW, w);
    if (w > meta.W) fail(`歌词「${ln.text}」宽 ${w}px，超出画面 ${meta.W}px`);
    if (ln.words && ln.words.length) {
      const joined = ln.words.map((x) => x.text).join('');
      if (joined !== ln.text) fail(`歌词「${ln.text}」的分词拼起来是「${joined}」`);
      for (let k = 1; k < ln.words.length; k++) {
        if (ln.words[k].start < ln.words[k - 1].start - 1e-6) fail(`歌词「${ln.text}」第 ${k} 个字时间倒退`);
      }
      const first = ln.words[0];
      const last = ln.words[ln.words.length - 1];
      if (Math.abs(first.start - ln.start) > 0.08) warn(`歌词「${ln.text}」首字比行首晚 ${((first.start - ln.start) * 1000).toFixed(0)}ms`);
      if (last.end > ln.end + 0.08) warn(`歌词「${ln.text}」末字超出行尾 ${((last.end - ln.end) * 1000).toFixed(0)}ms`);
    }
  }
  console.log(`  ok    ${lines.length} 行歌词，最宽 ${maxW}px（画面 ${meta.W}px）`);

  if (errors.length) for (const e of errors) fail('页面报错：' + e);
} finally {
  await browser.close();
}

console.log('');
console.log(`${fails.length ? 'FAILED' : 'PASSED'}  fail=${fails.length} warn=${warns.length}`);
process.exit(fails.length ? 1 : 0);
