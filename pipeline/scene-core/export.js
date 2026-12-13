/* In-browser export: VideoEncoder (WebCodecs) + mp4-muxer. No ffmpeg.
 * Served over localhost so WebCodecs is available; render.mjs handles POST /save.
 */

import { Muxer, ArrayBufferTarget } from '/node_modules/mp4-muxer/build/mp4-muxer.mjs';

function pickCodec(width, height) {
  if (width * height > 1280 * 720) return 'avc1.640028'; // High 4.0
  return 'avc1.42001f'; // Baseline 3.0
}

async function post(url, body, type) {
  const res = await fetch(url, {
    method: 'POST',
    headers: type ? { 'content-type': type } : undefined,
    body
  });
  if (!res.ok) throw new Error(`POST ${url} failed: ${res.status}`);
}

async function waitQueue(encoder, limit) {
  while (encoder.encodeQueueSize > limit) {
    await new Promise((r) => setTimeout(r, 0));
  }
}

window.exportVideo = async function exportVideo(opts) {
  const fps = opts.fps || 24;
  const total = opts.total;
  const start = opts.start || 0;
  const scale = opts.scale || 6;
  const W = 320;
  const H = 180;
  const outW = W * scale;
  const outH = H * scale;

  if (typeof VideoEncoder === 'undefined') {
    throw new Error('WebCodecs unavailable (need a secure context and Chromium-based browser)');
  }

  const codec = pickCodec(outW, outH);
  const bitrate = opts.bitrate || Math.round(outW * outH * fps * 0.12);
  const config = { codec, width: outW, height: outH, bitrate, framerate: fps };
  const support = await VideoEncoder.isConfigSupported(config);
  if (!support.supported) {
    throw new Error(
      `codec ${codec} unsupported at ${outW}x${outH}; run with --encoder ffmpeg instead`
    );
  }

  const src = document.getElementById('scene');
  const big = document.createElement('canvas');
  big.width = outW;
  big.height = outH;
  const bctx = big.getContext('2d', { alpha: false });
  bctx.imageSmoothingEnabled = false;

  const every = Math.max(1, opts.contactEvery || fps * 2);
  const cells = Math.ceil(total / every);
  const cols = Math.ceil(Math.sqrt(cells));
  const rows = Math.ceil(cells / cols);
  const sheet = opts.contact === false ? null : document.createElement('canvas');
  let sctx = null;
  if (sheet) {
    sheet.width = cols * W;
    sheet.height = rows * H;
    sctx = sheet.getContext('2d', { alpha: false });
    sctx.fillStyle = '#0b1026';
    sctx.fillRect(0, 0, sheet.width, sheet.height);
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: outW, height: outH },
    fastStart: 'in-memory'
  });

  let failure = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      failure = e;
    }
  });
  encoder.configure(config);

  const frameDuration = Math.round(1e6 / fps);
  const keyEvery = fps * 2;

  for (let i = 0; i < total; i++) {
    if (failure) throw failure;
    window.scene.renderAt(start + i / fps);
    bctx.drawImage(src, 0, 0, outW, outH);

    if (sctx && i % every === 0) {
      const cell = i / every;
      sctx.drawImage(src, (cell % cols) * W, Math.floor(cell / cols) * H, W, H);
    }

    const frame = new VideoFrame(big, {
      timestamp: Math.round((i * 1e6) / fps),
      duration: frameDuration
    });
    encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
    frame.close();

    await waitQueue(encoder, 6);
    if (i % fps === 0 || i === total - 1) {
      console.log(`frame ${i + 1}/${total}`);
    }
  }

  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  muxer.finalize();

  const buffer = muxer.target.buffer;
  await post('/save/video', buffer);

  if (sheet) {
    const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/png'));
    if (blob) await post('/save/contact', blob, 'image/png');
  }

  return {
    bytes: buffer.byteLength,
    width: outW,
    height: outH,
    codec,
    frames: total,
    contact: Boolean(sheet)
  };
};
