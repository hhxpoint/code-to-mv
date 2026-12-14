/* pixel scene demo — 320x180, 16 colors, deterministic render(t)
 * Palette: warm dusk (放学路上), 16 colors total.
 *
 * Layers: sky (Bayer8 ramp) / stars / moon / far ridge / near ridge /
 *         foreground / figure (12 fps) / dust (additive) / title.
 * Light buffer is additive and may exceed the palette at composite time.
 *
 * Determinism: no unseeded randomness, no wall clock, no previous-frame state.
 * All motion derives from t and the fixed demo beat grid (100 BPM).
 */

(function () {
  'use strict';

  const W = 320;
  const H = 180;
  const BEAT = 0.6; // 100 BPM, demo grid only; production reads audio.json

  const RAMPS = {
    sky: ['#6d7fa8', '#8f93b5', '#b99fae', '#dba59b', '#f0b184', '#f8c977', '#fde39b'],
    ground: ['#2b1c1a', '#4a2f2a', '#6e4536', '#96604a'],
    light: ['#fff3d0', '#ffd98a', '#f2b46a'],
    accent: ['#e8493a', '#f7a531']
  };

  const BAYER8 = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21]
  ];

  function hexToRgb(hex) {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];
  }

  const RGB = {};
  Object.keys(RAMPS).forEach(function (ramp) {
    RGB[ramp] = RAMPS[ramp].map(hexToRgb);
  });

  const SKY = RGB.sky;
  const GROUND = RGB.ground;
  const LIGHT = RGB.light;
  const ACCENT = RGB.accent;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const color = new Uint8Array(W * H * 3);
  const light = new Float32Array(W * H * 3);
  const skyCache = new Uint8Array(W * H * 3);

  (function buildSky() {
    for (let y = 0; y < H; y++) {
      const f = Math.pow(y / (H - 1), 1.3) * (SKY.length - 1);
      const base = Math.min(SKY.length - 2, Math.floor(f));
      const frac = f - base;
      for (let x = 0; x < W; x++) {
        const threshold = BAYER8[y & 7][x & 7] / 64;
        const c = SKY[frac > threshold ? base + 1 : base];
        const i = (y * W + x) * 3;
        skyCache[i] = c[0];
        skyCache[i + 1] = c[1];
        skyCache[i + 2] = c[2];
      }
    }
  })();

  const rand = mulberry32(20031214);
  const STARS = [];
  for (let i = 0; i < 84; i++) {
    STARS.push({
      x: Math.floor(rand() * W),
      y: 4 + Math.floor(rand() * 92),
      b: 0.25 + rand() * 0.75,
      phase: rand() * Math.PI * 2
    });
  }
  const DUST = [];
  for (let i = 0; i < 20; i++) {
    DUST.push({
      x: Math.floor(rand() * W),
      y: 60 + Math.floor(rand() * 110),
      speed: 5 + rand() * 9,
      phase: rand() * Math.PI * 2,
      b: 0.15 + rand() * 0.35
    });
  }
  const CRATERS = [
    { dx: -4, dy: -3, r: 2 },
    { dx: 3, dy: 2, r: 2 },
    { dx: -1, dy: 5, r: 1 }
  ];

  function put(x, y, c) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = (y * W + x) * 3;
    color[i] = c[0];
    color[i + 1] = c[1];
    color[i + 2] = c[2];
  }

  function addLight(x, y, r, g, b) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = (y * W + x) * 3;
    light[i] += r;
    light[i + 1] += g;
    light[i + 2] += b;
  }

  function ridgeTop(x, cfg, pan) {
    const u = (x + pan) * cfg.freq;
    const h =
      Math.sin(u + cfg.phase) * 0.62 +
      Math.sin(u * 2.17 + cfg.phase * 1.71) * 0.27 +
      Math.sin(u * 0.41 + 1.3) * 0.11;
    return Math.round(cfg.base - cfg.amp * h);
  }

  const FAR = { base: 118, amp: 11, freq: 0.021, phase: 0.6 };
  const NEAR = { base: 139, amp: 8, freq: 0.017, phase: 2.4 };
  const FORE = { base: 163, amp: 5, freq: 0.013, phase: 4.1 };

  function drawRidge(cfg, pan, col, shakeY) {
    for (let x = 0; x < W; x++) {
      const top = ridgeTop(x, cfg, pan) + shakeY;
      for (let y = top; y < H; y++) put(x, y, col);
    }
  }

  function drawStars(t) {
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      const tw = 0.5 + 0.5 * Math.sin(t * 2.3 + s.phase);
      const v = s.b * (0.35 + 0.65 * tw);
      addLight(s.x, s.y, v * 0.6, v * 0.5, v * 0.28);
    }
  }

  function drawMoon(t) {
    const cx = 252;
    const cy = 42;
    const r = 13;
    const pulse = 1 - ((t % BEAT) / BEAT);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        let c = LIGHT[0];
        for (let k = 0; k < CRATERS.length; k++) {
          const cr = CRATERS[k];
          const dx = x - cr.dx;
          const dy = y - cr.dy;
          if (dx * dx + dy * dy <= cr.r * cr.r) c = LIGHT[2];
        }
        put(cx + x, cy + y, c);
      }
    }
    // additive halo, not over the disc (keeps the cream face readable)
    const R = 46;
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        const d2 = x * x + y * y;
        if (d2 > R * R || d2 <= r * r) continue;
        const k = 1 - Math.sqrt(d2) / R;
        const g = k * k * (0.38 + 0.18 * pulse);
        addLight(cx + x, cy + y, g * 0.85, g * 0.62, g * 0.3);
      }
    }
  }

  function drawDust(t) {
    for (let i = 0; i < DUST.length; i++) {
      const p = DUST[i];
      const y = Math.round(((p.y - t * p.speed) % H + H) % H);
      const x = Math.round(p.x + Math.sin(t * 0.6 + p.phase) * 3);
      const b = p.b * (0.6 + 0.4 * Math.sin(t * 1.7 + p.phase));
      addLight(x, y, b * 0.55, b * 0.5, b * 0.35);
    }
  }

  function drawFigure(t, shakeY, pan) {
    const x0 = 88;
    const feet = ridgeTop(x0, FAR, pan) + shakeY - 1;
    const step = Math.floor(t * 12) % 4; // holds on twos
    const bob = step % 2 === 1 ? 1 : 0;
    const b = GROUND[0];

    for (let yy = 0; yy < 3; yy++) {
      for (let xx = 0; xx < 3; xx++) put(x0 + 1 + xx, feet - 13 - bob + yy, b);
    }
    for (let yy = 0; yy < 6; yy++) {
      for (let xx = 0; xx < 4; xx++) put(x0 + xx, feet - 10 - bob + yy, b);
    }
    const l1 = step < 2 ? 0 : 1;
    for (let yy = 0; yy < 3; yy++) {
      put(x0 + l1, feet - 4 + yy, b);
      put(x0 + 3 - l1, feet - 4 + yy, b);
    }
    // scarf: 1 px accent, 2-frame flutter
    const flutter = step % 2;
    const y = feet - 10 - bob;
    for (let i = 0; i < 5 + flutter * 2; i++) {
      put(x0 - 1 - i, y + (i > 3 ? flutter : 0), i < 4 ? ACCENT[0] : ACCENT[1]);
    }
  }

  const FONT = {
    C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
    ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
  };

  function drawText(text, x, y, scale, c, shadow) {
    if (shadow) drawText(text, x + scale, y + scale, scale, shadow, null);
    let cx = x;
    for (let i = 0; i < text.length; i++) {
      const glyph = FONT[text[i]] || FONT[' '];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] !== '#') continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              put(cx + col * scale + sx, y + row * scale + sy, c);
            }
          }
        }
      }
      cx += 6 * scale;
    }
  }

  function titleWidth(text, scale) {
    return text.length * 6 * scale - scale;
  }

  let canvas = null;
  let ctx = null;
  let image = null;

  function ensureCanvas() {
    if (ctx) return;
    canvas = document.getElementById('scene');
    if (!canvas) throw new Error('missing <canvas id="scene">');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    image = ctx.createImageData(W, H);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  }

  function renderAt(t, opts) {
    ensureCanvas();
    const time = Math.max(0, t);
    const withLight = !(opts && opts.light === false);
    const withTitle = !(opts && opts.title === false);

    color.set(skyCache);
    light.fill(0);

    const beatIndex = Math.floor(time / BEAT);
    const shakeY = beatIndex % 4 === 0 && time % BEAT < 3 / 24 ? 1 : 0;
    const panFar = beatIndex * 2;
    const panNear = beatIndex * 4;
    const panFore = beatIndex * 6;

    drawStars(time);
    drawMoon(time);
    drawRidge(FAR, panFar, GROUND[3], shakeY);
    drawFigure(time, shakeY, panFar);
    drawRidge(NEAR, panNear, GROUND[2], shakeY);
    drawRidge(FORE, panFore, GROUND[1], shakeY);

    // grass tufts on the foreground, seeded per column
    const tuftRand = mulberry32(77);
    for (let i = 0; i < 90; i++) {
      const gx = Math.floor(tuftRand() * W);
      const h = 1 + Math.floor(tuftRand() * 2);
      const top = ridgeTop(gx, FORE, panFore) + shakeY;
      for (let k = 0; k < h; k++) put(gx, top - 1 - k, GROUND[0]);
    }

    drawDust(time);

    if (withTitle) {
      const title = 'CODE TO MV';
      drawText(title, Math.round((W - titleWidth(title, 2)) / 2), 24, 2, LIGHT[0], GROUND[0]);
    }

    const data = image.data;
    for (let i = 0, j = 0; i < W * H; i++, j += 4) {
      const k = i * 3;
      const r = color[k] + (withLight ? light[k] * 255 : 0);
      const g = color[k + 1] + (withLight ? light[k + 1] * 255 : 0);
      const b = color[k + 2] + (withLight ? light[k + 2] * 255 : 0);
      data[j] = r > 255 ? 255 : r;
      data[j + 1] = g > 255 ? 255 : g;
      data[j + 2] = b > 255 ? 255 : b;
    }
    ctx.putImageData(image, 0, 0);
  }

  window.scene = {
    W: W,
    H: H,
    bpm: 100,
    palette: RAMPS,
    renderAt: renderAt
  };
})();
