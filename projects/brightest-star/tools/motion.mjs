#!/usr/bin/env node
/* 逐帧像素变化统计。
 *
 *   node projects/brightest-star/tools/motion.mjs <video.mp4> [tol]
 *
 * docs/06-qa.md 的 freezedetect 用的是「整帧平均绝对差 < 0.3%」，
 * 像素画的慢速平移（每帧只动几十个像素）会被误判成冻结。
 * 这里把视频缩回原生 320×180，按格心取色，统计相邻帧真正变化的像素数：
 *   - changed == 0 才是真的顿帧（合法 ≤ 6 帧）
 *   - changed 很小但 > 0 是慢速平移，不算卡住
 * tol 是判定「这个像素变了」的单通道差值（默认 8，滤掉 x264 的细微噪声）。
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

const file = process.argv[2];
if (!file) {
  console.error('usage: motion.mjs <video.mp4> [tol]');
  process.exit(2);
}
const tol = Number(process.argv[3] || 8);
const W = 320;
const H = 180;
const FRAME = W * H * 3;

const ff = spawn(
  ffmpegPath,
  ['-v', 'error', '-i', file, '-vf', `scale=${W}:${H}:flags=neighbor`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
  { stdio: ['ignore', 'pipe', 'inherit'] }
);

let prev = null;
let n = 0;
let buf = Buffer.alloc(0);
const changes = [];
const maes = [];

function handle(frame) {
  if (prev) {
    let changed = 0;
    let sad = 0;
    for (let i = 0; i < FRAME; i += 3) {
      const dr = Math.abs(frame[i] - prev[i]);
      const dg = Math.abs(frame[i + 1] - prev[i + 1]);
      const db = Math.abs(frame[i + 2] - prev[i + 2]);
      sad += dr + dg + db;
      if (dr > tol || dg > tol || db > tol) changed++;
    }
    changes.push(changed);
    maes.push(sad / (W * H * 3 * 255));
  } else {
    changes.push(-1);
    maes.push(0);
  }
  prev = Buffer.from(frame);
  n++;
}

ff.stdout.on('data', (chunk) => {
  buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
  while (buf.length >= FRAME) {
    handle(buf.subarray(0, FRAME));
    buf = buf.subarray(FRAME);
  }
});

ff.on('close', () => {
  const pairs = changes.length - 1;
  if (!pairs) {
    console.log('no frames');
    process.exit(1);
  }

  // 最长的「零变化」连续段
  let runStart = -1;
  let worstStill = 0;
  let worstStillAt = 0;
  const stillRuns = [];
  for (let i = 1; i <= pairs; i++) {
    if (changes[i] === 0) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      const len = i - runStart;
      stillRuns.push([runStart, len]);
      if (len > worstStill) {
        worstStill = len;
        worstStillAt = runStart;
      }
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    const len = pairs + 1 - runStart;
    stillRuns.push([runStart, len]);
    if (len > worstStill) {
      worstStill = len;
      worstStillAt = runStart;
    }
  }

  const moving = changes.slice(1).filter((c) => c > 0);
  const avg = moving.reduce((a, b) => a + b, 0) / Math.max(1, moving.length);
  const sorted = changes.slice(1).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  // freezedetect 等价判据（n=0.003）：整帧平均差低于阈值的连续段
  let fStart = -1;
  let worstFreeze = 0;
  let worstFreezeAt = 0;
  for (let i = 1; i <= pairs; i++) {
    if (maes[i] < 0.003) {
      if (fStart < 0) fStart = i;
    } else if (fStart >= 0) {
      const len = i - fStart;
      if (len > worstFreeze) {
        worstFreeze = len;
        worstFreezeAt = fStart;
      }
      fStart = -1;
    }
  }

  console.log(`frames            ${n}`);
  console.log(`tol               ${tol}`);
  console.log(`changed px/frame  median ${median} · mean(动帧) ${avg.toFixed(1)}`);
  console.log(`真静止（0 变化）  ${stillRuns.length} 段，最长 ${worstStill} 帧 @ ${(worstStillAt / 24).toFixed(2)}s`);
  for (const [s, len] of stillRuns.filter((r) => r[1] >= 6)) {
    console.log(`    ${(s / 24).toFixed(2)}s  ${len} 帧`);
  }
  console.log(
    `MAE<0.003 连续段  最长 ${worstFreeze} 帧 @ ${(worstFreezeAt / 24).toFixed(2)}s（freezedetect n=0.003 等价）`
  );

  // 每 2 秒一格的运动量时间线：找出「几乎不动」的低运动窗口
  const WIN = 48;
  const low = [];
  for (let i = 1; i <= pairs; i += WIN) {
    const slice = changes.slice(i, i + WIN);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    if (mean < 60) low.push(`${(i / 24).toFixed(1)}s mean ${mean.toFixed(0)}px`);
  }
  console.log(`低运动窗口      ${low.length ? low.join(' · ') : '无（每 2s 平均变化 ≥ 60px）'}`);
});
