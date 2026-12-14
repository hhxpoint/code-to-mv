#!/usr/bin/env node
/* Render scene-core deterministically.
 *
 * Two backends:
 *   ffmpeg     Playwright screenshots (native 320x180 PNG) -> x264 nearest upscale
 *   webcodecs  in-page VideoEncoder + mp4-muxer -> MP4 (no ffmpeg at all)
 *
 * Usage:
 *   node pipeline/scene-core/render.mjs --out out/scene-demo.mp4 --duration 12
 *   node pipeline/scene-core/render.mjs --encoder webcodecs --duration 12
 *
 * Options:
 *   --out <file>       output mp4 (default out/scene-demo.mp4)
 *   --duration <s>     length in seconds (default 12)
 *   --start <s>        first timestamp (default 0)
 *   --fps <n>          frame rate (default 24)
 *   --scale <n>        integer upscale (default 6 -> 1920x1080)
 *   --encoder <mode>   auto | ffmpeg | webcodecs (default auto)
 *   --ffmpeg <path>    explicit ffmpeg binary
 *   --crf <n>          x264 crf, ffmpeg backend only (default 15)
 *   --bitrate <bps>    WebCodecs bitrate (default outW*outH*fps*0.12)
 *   --audio <file>     mux an audio track (ffmpeg backend only)
 *   --audio-gain <dB>  trim the muxed audio (default 0; AAC overshoots true peak)
 *   --html <file>      scene html (default index.html next to this file)
 *   --channel <name>   installed browser: chrome | msedge (else bundled chromium)
 *   --keep-frames      keep PNG sequence (ffmpeg backend)
 *   --no-contact       skip contact sheet
 */

import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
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
const encoderMode = String(arg('encoder', 'auto'));
const crf = Number(arg('crf', 15));
const bitrateArg = Number(arg('bitrate', 0));
const audioArg = arg('audio', null);
const audioGain = Number(arg('audio-gain', 0));

if (!Number.isFinite(duration) || duration <= 0) fail('--duration must be > 0');
if (!Number.isFinite(fps) || fps <= 0) fail('--fps must be > 0');
if (!['auto', 'ffmpeg', 'webcodecs'].includes(encoderMode)) {
  fail('--encoder must be auto | ffmpeg | webcodecs');
}
if (!fs.existsSync(html)) fail('html not found: ' + html);
if (audioArg && !fs.existsSync(audioArg)) fail('audio not found: ' + audioArg);
if (!Number.isFinite(audioGain)) fail('--audio-gain must be a number in dB');

const total = Math.round(duration * fps);

function fail(message) {
  console.error('error: ' + message);
  process.exit(2);
}

async function resolveFfmpeg() {
  const explicit = arg('ffmpeg', null);
  if (typeof explicit === 'string') {
    if (!fs.existsSync(explicit)) fail('--ffmpeg path not found: ' + explicit);
    return explicit;
  }
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0) return 'ffmpeg';
  try {
    const mod = await import('@ffmpeg-installer/ffmpeg');
    const candidate = mod.default?.path || mod.path;
    if (candidate && fs.existsSync(candidate)) return candidate;
  } catch {
    /* package not installed */
  }
  return null;
}

function mimeFor(file) {
  const ext = path.extname(file).toLowerCase();
  return (
    {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.mjs': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.wav': 'audio/wav'
    }[ext] || 'application/octet-stream'
  );
}

function startServer(outPath) {
  const contactPath = path.join(path.dirname(outPath), 'contact.png');
  let active = 0;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && (url.pathname === '/save/video' || url.pathname === '/save/contact')) {
      const target = url.pathname === '/save/video' ? outPath : contactPath;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const tmp = target + '.part';
      const stream = fs.createWriteStream(tmp);
      let bytes = 0;
      active++;
      req.on('data', (chunk) => {
        bytes += chunk.length;
        stream.write(chunk);
      });
      req.on('end', () => {
        stream.end(() => {
          fs.renameSync(tmp, target);
          active--;
          res.writeHead(200, { 'content-type': 'text/plain' });
          res.end(String(bytes));
        });
      });
      req.on('error', () => {
        active--;
        res.writeHead(500);
        res.end('write error');
      });
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/') pathname = '/pipeline/scene-core/export.html';
      const abs = path.resolve(REPO, '.' + pathname);
      if (!abs.startsWith(REPO + path.sep)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      fs.stat(abs, (err, stat) => {
        if (err || !stat.isFile()) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        res.writeHead(200, {
          'content-type': mimeFor(abs),
          'content-length': stat.size,
          'cache-control': 'no-store'
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(abs).pipe(res);
      });
      return;
    }
    res.writeHead(405);
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, contactPath, pending: () => active });
    });
  });
}

async function renderWithFfmpeg(ffmpegPath, browser) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'code-to-mv-'));
  const framePath = (i) => path.join(tmp, `frame_${String(i).padStart(5, '0')}.png`);

  const page = await browser.newPage({
    viewport: { width: 400, height: 300 },
    deviceScaleFactor: 1
  });
  const url = pathToFileURL(html).href + '?export';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(
    () => window.scene && typeof window.scene.renderAt === 'function',
    null,
    { timeout: 15000 }
  );
  await page.addStyleTag({
    content: '#scene{width:320px!important;height:180px!important}'
  });

  const canvas = page.locator('#scene');
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    await page.evaluate((tt) => window.scene.renderAt(tt), start + i / fps);
    await canvas.screenshot({ path: framePath(i) });
    if (i % Math.max(1, Math.round(fps)) === 0) {
      process.stdout.write(`\rframe ${i + 1}/${total}`);
    }
  }
  process.stdout.write(`\rframe ${total}/${total}\n`);
  await page.close();
  console.log(`captured ${total} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const vf = `scale=iw*${scale}:ih*${scale}:flags=neighbor`;
  const inputArgs = ['-framerate', String(fps), '-i', path.join(tmp, 'frame_%05d.png')];
  if (audioArg) inputArgs.push('-ss', String(start), '-i', audioArg);
  const encode = spawnSync(
    ffmpegPath,
    [
      '-y',
      ...inputArgs,
      '-vf', vf,
      '-c:v', 'libx264',
      '-crf', String(crf),
      '-preset', 'slow',
      '-tune', 'animation',
      '-pix_fmt', 'yuv420p',
      ...(audioArg
        ? [
            '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
            ...(audioGain ? ['-af', `volume=${audioGain}dB`] : []),
            '-shortest'
          ]
        : ['-an']),
      '-movflags', '+faststart',
      outFile
    ],
    { stdio: 'inherit' }
  );
  if (encode.status !== 0) {
    console.error('ffmpeg encode failed; frames kept at ' + tmp);
    process.exit(1);
  }

  const size = fs.statSync(outFile).size;
  console.log(`wrote ${outFile} (${(size / 1024 / 1024).toFixed(2)} MB, ${scale}x)`);

  if (withContact) {
    const contact = path.join(path.dirname(outFile), 'contact.png');
    const cells = Math.max(1, Math.min(30, Math.floor(duration / 2)));
    const cols = Math.ceil(Math.sqrt(cells));
    const rows = Math.ceil(cells / cols);
    const tile = spawnSync(
      ffmpegPath,
      [
        '-y',
        '-i', outFile,
        '-vf', `select=not(mod(n\\,${fps * 2})),scale=320:180:flags=neighbor,tile=${cols}x${rows}`,
        '-frames:v', '1',
        contact
      ],
      { stdio: 'inherit' }
    );
    if (tile.status === 0) console.log(`contact sheet: ${contact}`);
  }

  if (keepFrames) console.log(`frames kept: ${tmp}`);
  else fs.rmSync(tmp, { recursive: true, force: true });
}

async function renderWithWebCodecs(browser) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const { server, port, contactPath } = await startServer(outFile);
  try {
    const page = await browser.newPage({
      viewport: { width: 400, height: 300 },
      deviceScaleFactor: 1
    });
    page.on('console', (msg) => {
      const text = msg.text();
      if (text.startsWith('frame ')) process.stdout.write('\r' + text);
    });
    page.on('pageerror', (err) => console.error('page error: ' + err.message));

    await page.goto(`http://127.0.0.1:${port}/pipeline/scene-core/export.html`, {
      waitUntil: 'load'
    });
    await page.waitForFunction(
      () => window.scene && typeof window.exportVideo === 'function',
      null,
      { timeout: 15000 }
    );
    page.setDefaultTimeout(0);

    const t0 = Date.now();
    const result = await page.evaluate(
      (opts) => window.exportVideo(opts),
      {
        fps,
        total,
        start,
        scale,
        bitrate: bitrateArg || 0,
        contact: withContact
      }
    );
    process.stdout.write('\n');
    await page.close();

    if (!fs.existsSync(outFile) || fs.statSync(outFile).size === 0) {
      fail('WebCodecs export produced no file');
    }
    const size = fs.statSync(outFile).size;
    console.log(
      `wrote ${outFile} (${(size / 1024 / 1024).toFixed(2)} MB, ${result.width}x${result.height}, ` +
        `${result.codec}, ${result.frames} frames, ${((Date.now() - t0) / 1000).toFixed(1)}s)`
    );
    if (withContact && fs.existsSync(contactPath)) {
      console.log(`contact sheet: ${contactPath}`);
    }
  } finally {
    server.close();
  }
}

const resolvedFfmpeg = await resolveFfmpeg();
let mode = encoderMode;
if (mode === 'auto') mode = resolvedFfmpeg ? 'ffmpeg' : 'webcodecs';
if (mode === 'webcodecs' && audioArg) {
  fail('audio muxing needs ffmpeg; drop --audio or switch to --encoder ffmpeg');
}
if (mode === 'ffmpeg' && !resolvedFfmpeg) {
  fail('no ffmpeg found; install it, run `npm i`, or use --encoder webcodecs');
}
console.log(
  `encoder: ${mode}${mode === 'ffmpeg' ? ` (${resolvedFfmpeg})` : ' (in-browser, no ffmpeg)'}`
);

async function launchBrowser() {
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
    console.error('hint: run `npx playwright install chromium` or pass --channel chrome');
    throw first;
  }
}

const browser = await launchBrowser();

try {
  if (mode === 'ffmpeg') await renderWithFfmpeg(resolvedFfmpeg, browser);
  else await renderWithWebCodecs(browser);
} catch (err) {
  console.error('\nrender failed: ' + (err && err.message ? err.message : err));
  process.exitCode = 1;
} finally {
  await browser.close();
}
