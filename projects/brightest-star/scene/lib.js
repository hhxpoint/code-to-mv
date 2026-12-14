/* lib.js — 共享像素工具箱（brightest-star）
 *
 * 320x180 / 32 色 / Bayer8 有序抖动 / 双缓冲（color + 加色 light）。
 * 全部绘制走整数坐标；任何随 t 变化的位移必须先 Math.round。
 * 没有 Math.random / Date.now：随机量只来自 mulberry32(seed) 或 hash2(x,y,seed)。
 */
(function () {
  'use strict';

  var W = 320;
  var H = 180;
  var MV = (window.MV = window.MV || {});

  /* ------------------------------------------------------------------ palette */

  var PAL = {};

  function hexToRgb(hex) {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];
  }

  function initPalette(ramps) {
    Object.keys(ramps).forEach(function (k) {
      PAL[k] = ramps[k].map(hexToRgb);
    });
  }

  /* ------------------------------------------------------------------ buffers */

  function mkBuf() {
    return { color: new Uint8Array(W * H * 3), light: new Float32Array(W * H * 3) };
  }

  var BUFS = [mkBuf(), mkBuf()];
  var cur = 0;

  function useBuffer(i) {
    cur = i;
  }

  function clearLight() {
    BUFS[cur].light.fill(0);
  }

  function clearColor(c) {
    var b = BUFS[cur].color;
    for (var i = 0; i < b.length; i += 3) {
      b[i] = c[0];
      b[i + 1] = c[1];
      b[i + 2] = c[2];
    }
  }

  /* ------------------------------------------------------------------ primitives */

  function put(x, y, c) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    var b = BUFS[cur].color;
    var i = (y * W + x) * 3;
    b[i] = c[0];
    b[i + 1] = c[1];
    b[i + 2] = c[2];
  }

  function get(x, y) {
    if (x < 0 || x >= W || y < 0 || y >= H) return [0, 0, 0];
    var b = BUFS[cur].color;
    var i = (y * W + x) * 3;
    return [b[i], b[i + 1], b[i + 2]];
  }

  function rect(x, y, w, h, c) {
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) put(x + xx, y + yy, c);
    }
  }

  function hline(x, y, w, c) {
    rect(x, y, w, 1, c);
  }

  function vline(x, y, h, c) {
    rect(x, y, 1, h, c);
  }

  function line(x0, y0, x1, y1, c) {
    var dx = Math.abs(x1 - x0);
    var dy = -Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1;
    var sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    var guard = 0;
    while (guard++ < 4096) {
      put(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  function disc(cx, cy, r, c) {
    for (var y = -r; y <= r; y++) {
      for (var x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) put(cx + x, cy + y, c);
      }
    }
  }

  function ring(cx, cy, r, c) {
    for (var y = -r; y <= r; y++) {
      for (var x = -r; x <= r; x++) {
        var d = x * x + y * y;
        if (d <= r * r && d > (r - 1) * (r - 1)) put(cx + x, cy + y, c);
      }
    }
  }

  /* ------------------------------------------------------------------ light buffer */

  function addLight(x, y, r, g, b) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    var l = BUFS[cur].light;
    var i = (y * W + x) * 3;
    l[i] += r;
    l[i + 1] += g;
    l[i + 2] += b;
  }

  function addLightC(x, y, c, k) {
    addLight(x, y, (c[0] / 255) * k, (c[1] / 255) * k, (c[2] / 255) * k);
  }

  function addLightDisc(cx, cy, R, c, k) {
    var r2 = R * R;
    for (var y = -R; y <= R; y++) {
      for (var x = -R; x <= R; x++) {
        var d2 = x * x + y * y;
        if (d2 > r2) continue;
        var f = 1 - Math.sqrt(d2) / R;
        addLightC(cx + x, cy + y, c, k * f * f);
      }
    }
  }

  /* 前景挡住后面的光晕时，把这一格的 light 清零（整帧清零用 clearLight()） */
  function cutLight(x, y) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    var l = BUFS[cur].light;
    var i = (y * W + x) * 3;
    l[i] = 0;
    l[i + 1] = 0;
    l[i + 2] = 0;
  }

  /* ------------------------------------------------------------------ dither */

  var BAYER8 = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21]
  ];

  function bayer(x, y) {
    return (BAYER8[y & 7][x & 7] + 0.5) / 64;
  }

  /* 两条色之间做有序抖动：f=0 → c0，f=1 → c1 */
  function dither2(c0, c1, f, x, y) {
    return f > bayer(x, y) ? c1 : c0;
  }

  /* 色阶抖动：f 是 0..(ramp.length-1) 的浮点位置 */
  function ditherRamp(ramp, f, x, y) {
    if (f <= 0) return ramp[0];
    var last = ramp.length - 1;
    if (f >= last) return ramp[last];
    var base = Math.floor(f);
    return f - base > bayer(x, y) ? ramp[base + 1] : ramp[base];
  }

  /* 整屏竖向抖动渐变：fy(y) 返回色阶浮点位置 */
  function fillSky(ramp, fy) {
    for (var y = 0; y < H; y++) {
      var f = fy(y);
      for (var x = 0; x < W; x++) put(x, y, ditherRamp(ramp, f, x, y));
    }
  }

  /* ------------------------------------------------------------------ rng */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, s) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  /* ------------------------------------------------------------------ beats */

  var BEATS = [];
  var DOWNBEATS = [];

  function initBeats(beats, downbeats) {
    BEATS = beats.slice();
    DOWNBEATS = downbeats.slice();
  }

  function lastIndex(list, t) {
    var lo = 0;
    var hi = list.length - 1;
    var ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (list[mid] <= t) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  }

  function beatIndex(t) {
    return lastIndex(BEATS, t);
  }

  /* 连续拍位：整数拍 + 拍内相位。镜头平移用它，按拍跳会像幻灯片 */
  function beatPos(t) {
    return beatIndex(t) + beatPhase(t);
  }

  function beatPhase(t) {
    var i = lastIndex(BEATS, t);
    if (i < 0) return 0;
    var a = BEATS[i];
    var b = i + 1 < BEATS.length ? BEATS[i + 1] : a + 0.55;
    return Math.min(1, Math.max(0, (t - a) / (b - a)));
  }

  function beatLen(t) {
    var i = lastIndex(BEATS, t);
    if (i < 0) return 0.55;
    var a = BEATS[i];
    var b = i + 1 < BEATS.length ? BEATS[i + 1] : a + 0.55;
    return b - a;
  }

  function isDownbeat(t) {
    return lastIndex(DOWNBEATS, t) >= 0;
  }

  /* 1 → 0 的拍内衰减脉冲 */
  function pulse(t, sharp) {
    var p = beatPhase(t);
    return Math.pow(1 - p, sharp || 2);
  }

  function snapToBeat(t, tol) {
    var i = lastIndex(BEATS, t);
    var best = t;
    var bestD = Infinity;
    for (var k = Math.max(0, i - 1); k <= Math.min(BEATS.length - 1, i + 1); k++) {
      var d = Math.abs(BEATS[k] - t);
      if (d < bestD) {
        bestD = d;
        best = BEATS[k];
      }
    }
    return bestD <= (tol === undefined ? 0.042 : tol) ? best : t;
  }

  /* ------------------------------------------------------------------ text */

  var FONT_FAMILY = 'Ark Pixel 12';
  var SC = 4; // 4x 超采样后取格心，保证 1-bit 字形
  var tcanvas = null;
  var tctx = null;
  var glyphCache = {};

  function ensureTextCanvas() {
    if (tctx) return;
    tcanvas = document.createElement('canvas');
    tcanvas.width = 64 * SC;
    tcanvas.height = 16 * SC;
    tctx = tcanvas.getContext('2d', { willReadFrequently: true });
  }

  function glyph(ch) {
    if (glyphCache[ch]) return glyphCache[ch];
    ensureTextCanvas();
    tctx.fillStyle = '#000';
    tctx.fillRect(0, 0, tcanvas.width, tcanvas.height);
    tctx.fillStyle = '#fff';
    tctx.font = 12 * SC + 'px "' + FONT_FAMILY + '"';
    tctx.textBaseline = 'alphabetic';
    var advCells = Math.max(1, Math.round(tctx.measureText(ch).width / SC));
    tctx.fillText(ch, 0, 40); // 12 格字框顶 = 基线 - 40
    var data = tctx.getImageData(0, 0, advCells * SC, 12 * SC).data;
    var mask = new Uint8Array(advCells * 12);
    for (var cy = 0; cy < 12; cy++) {
      for (var cx = 0; cx < advCells; cx++) {
        var a = data[((cy * SC + 2) * (advCells * SC) + (cx * SC + 2)) * 4];
        mask[cy * advCells + cx] = a >= 128 ? 1 : 0;
      }
    }
    glyphCache[ch] = { w: advCells, mask: mask };
    return glyphCache[ch];
  }

  function textWidth(str) {
    var w = 0;
    for (var i = 0; i < str.length; i++) w += glyph(str[i]).w;
    return w;
  }

  /* 1px 描边（8 邻域），描边色必须是调色板色 */
  function drawText(str, x, y, c, outline) {
    var px = Math.round(x);
    var py = Math.round(y);
    if (outline) {
      for (var pass = 0; pass < 2; pass++) {
        var cx0 = px;
        for (var i = 0; i < str.length; i++) {
          var g = glyph(str[i]);
          for (var gy = 0; gy < 12; gy++) {
            for (var gx = 0; gx < g.w; gx++) {
              if (!g.mask[gy * g.w + gx]) continue;
              if (pass === 0) {
                for (var oy = -1; oy <= 1; oy++) {
                  for (var ox = -1; ox <= 1; ox++) {
                    if (ox === 0 && oy === 0) continue;
                    put(cx0 + gx + ox, py + gy + oy, outline);
                  }
                }
              } else {
                put(cx0 + gx, py + gy, c);
              }
            }
          }
          cx0 += g.w;
        }
      }
      return;
    }
    var cx = px;
    for (var j = 0; j < str.length; j++) {
      var gg = glyph(str[j]);
      for (var yy = 0; yy < 12; yy++) {
        for (var xx = 0; xx < gg.w; xx++) {
          if (gg.mask[yy * gg.w + xx]) put(cx + xx, py + yy, c);
        }
      }
      cx += gg.w;
    }
  }

  function drawTextCentered(str, y, c, outline, cx) {
    var w = textWidth(str);
    drawText(str, Math.round(((cx === undefined ? W / 2 : cx) - w / 2)), y, c, outline);
  }

  /* ------------------------------------------------------------------ sprites */

  function drawSprite(rows, x, y, map, flip) {
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var w = row.length;
      for (var i = 0; i < w; i++) {
        var ch = row[i];
        if (ch === '.' || ch === ' ') continue;
        var c = map[ch];
        if (!c) continue;
        put(x + (flip ? w - 1 - i : i), y + r, c);
      }
    }
  }

  /* ------------------------------------------------------------------ export */

  window.MVLib = {
    W: W,
    H: H,
    PAL: PAL,
    initPalette: initPalette,
    BUFS: BUFS,
    useBuffer: useBuffer,
    clearLight: clearLight,
    clearColor: clearColor,
    put: put,
    get: get,
    rect: rect,
    hline: hline,
    vline: vline,
    line: line,
    disc: disc,
    ring: ring,
    addLight: addLight,
    addLightC: addLightC,
    addLightDisc: addLightDisc,
    cutLight: cutLight,
    bayer: bayer,
    dither2: dither2,
    ditherRamp: ditherRamp,
    fillSky: fillSky,
    mulberry32: mulberry32,
    hash2: hash2,
    initBeats: initBeats,
    beatIndex: beatIndex,
    beatPos: beatPos,
    beatPhase: beatPhase,
    beatLen: beatLen,
    isDownbeat: isDownbeat,
    pulse: pulse,
    snapToBeat: snapToBeat,
    glyph: glyph,
    textWidth: textWidth,
    drawText: drawText,
    drawTextCentered: drawTextCentered,
    drawSprite: drawSprite
  };
})();
