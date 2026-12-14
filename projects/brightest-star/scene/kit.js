/* kit.js — 场景公用元素：天空、星星、星芒、山脊、城市、人物、弹珠、光束、粉笔灰。
 * 全部是纯函数（t → 像素），无跨帧状态。
 */
(function () {
  'use strict';

  var L = window.MVLib;
  var PAL = L.PAL;
  var W = L.W;
  var H = L.H;
  var put = L.put;
  var rect = L.rect;
  var line = L.line;
  var disc = L.disc;
  var addLight = L.addLight;
  var addLightC = L.addLightC;
  var addLightDisc = L.addLightDisc;
  var bayer = L.bayer;
  var dither2 = L.dither2;
  var ditherRamp = L.ditherRamp;
  var hash2 = L.hash2;
  var mulberry32 = L.mulberry32;

  /* ------------------------------------------------------------------ 天空 */

  function skyBand(ramp, y0, y1, f0, f1, gamma) {
    var a = Math.max(0, y0);
    var b = Math.min(H, y1);
    var span = Math.max(1, b - a - 1);
    for (var y = a; y < b; y++) {
      var k = (y - a) / span;
      var f = f0 + (f1 - f0) * Math.pow(k, gamma || 1);
      for (var x = 0; x < W; x++) put(x, y, ditherRamp(ramp, f, x, y));
    }
  }

  /* 横向也有变化的抖动天空（黄昏时地平线一侧更亮） */
  function skyBandSheared(ramp, y0, y1, f0, f1, gamma, shear) {
    var a = Math.max(0, y0);
    var b = Math.min(H, y1);
    var span = Math.max(1, b - a - 1);
    for (var y = a; y < b; y++) {
      for (var x = 0; x < W; x++) {
        var k = (y - a + (x - W / 2) * (shear || 0)) / span;
        if (k < 0) k = 0;
        if (k > 1) k = 1;
        var f = f0 + (f1 - f0) * Math.pow(k, gamma || 1);
        put(x, y, ditherRamp(ramp, f, x, y));
      }
    }
  }

  /* 只填一块矩形（窗洞、门洞） */
  function skyRect(ramp, x0, x1, y0, y1, f0, f1, gamma) {
    var a = Math.max(0, y0);
    var b = Math.min(H, y1);
    var xa = Math.max(0, x0);
    var xb = Math.min(W, x1);
    var span = Math.max(1, b - a - 1);
    for (var y = a; y < b; y++) {
      var k = (y - a) / span;
      var f = f0 + (f1 - f0) * Math.pow(k, gamma || 1);
      for (var x = xa; x < xb; x++) put(x, y, ditherRamp(ramp, f, x, y));
    }
  }

  /* 两色竖向抖动墙 */
  function wallBand(y0, y1, c0, c1) {
    var a = Math.max(0, y0);
    var b = Math.min(H, y1);
    var span = Math.max(1, b - a - 1);
    for (var y = a; y < b; y++) {
      var f = (y - a) / span;
      for (var x = 0; x < W; x++) put(x, y, dither2(c0, c1, f, x, y));
    }
  }

  function mixRamp(a, b) {
    return a.concat(b);
  }

  /* 扁云：半椭圆 + 底部一条亮边 */
  function cloud(cx, cy, w, c, c2) {
    for (var x = -w; x <= w; x++) {
      var h = Math.round(Math.sqrt(Math.max(0, 1 - (x * x) / (w * w))) * 3);
      for (var y = -h; y <= 0; y++) put(cx + x, cy + y, y === 0 && c2 ? c2 : c);
    }
    for (var x2 = -Math.round(w * 0.55); x2 <= Math.round(w * 0.2); x2++) {
      var h2 = Math.round(Math.sqrt(Math.max(0, 1 - ((x2 + w * 0.2) * (x2 + w * 0.2)) / (w * w * 0.5))) * 2);
      for (var y2 = -h2; y2 <= -1; y2++) put(cx + x2, cy + y2 - 2, c);
    }
  }

  /* ------------------------------------------------------------------ 星星 */

  var STARS = [];
  (function () {
    var r = mulberry32(20111214);
    for (var i = 0; i < 130; i++) {
      STARS.push({
        x: Math.floor(r() * W),
        y: Math.floor(r() * 128),
        b: 0.22 + r() * 0.78,
        ph: r() * Math.PI * 2,
        big: r() > 0.9
      });
    }
  })();

  function starfield(t, o) {
    o = o || {};
    var maxY = o.maxY === undefined ? 128 : o.maxY;
    var gain = o.gain === undefined ? 1 : o.gain;
    var speed = o.speed === undefined ? 2.1 : o.speed;
    var ox = o.ox || 0;
    var oy = o.oy || 0;
    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      var y = s.y + oy;
      if (y < 0 || y >= maxY) continue;
      var x = (((s.x + ox) % W) + W) % W;
      var tw = 0.5 + 0.5 * Math.sin(t * speed + s.ph);
      var v = s.b * (0.3 + 0.7 * tw) * gain;
      addLight(x, y, v * 0.6, v * 0.66, v * 0.9);
      if (s.big && tw > 0.78) {
        addLight(x - 1, y, v * 0.28, v * 0.31, v * 0.42);
        addLight(x + 1, y, v * 0.28, v * 0.31, v * 0.42);
        addLight(x, y - 1, v * 0.28, v * 0.31, v * 0.42);
        addLight(x, y + 1, v * 0.28, v * 0.31, v * 0.42);
      }
    }
  }

  /* ------------------------------------------------------------------ 星芒（贯穿全片的母题） */

  function bigStar(cx, cy, t, o) {
    o = o || {};
    var k = o.bright === undefined ? 1 : o.bright;
    var R = o.ray === undefined ? 9 : o.ray;
    var halo = o.halo === undefined ? 30 : o.halo;
    var p = o.pulse === undefined ? 0 : o.pulse;
    var core = o.core || PAL.light[0];
    var near = o.near || PAL.light[1];
    var far = o.far || PAL.light[2];
    if (halo > 0) addLightDisc(cx, cy, halo, PAL.light[1], 0.5 * k);
    if (halo > 8) addLightDisc(cx, cy, Math.round(halo / 3), PAL.light[0], 0.55 * k);
    var len = Math.max(2, Math.round(R * (0.62 + 0.38 * p)));
    var split = Math.max(1, Math.round(len * 0.45));
    for (var i = 1; i <= len; i++) {
      var c = i <= split ? near : far;
      put(cx + i, cy, c);
      put(cx - i, cy, c);
      put(cx, cy + i, c);
      put(cx, cy - i, c);
    }
    var d = Math.max(1, Math.round(len * 0.34));
    for (var j = 1; j <= d; j++) {
      put(cx + j, cy + j, far);
      put(cx - j, cy + j, far);
      put(cx + j, cy - j, far);
      put(cx - j, cy - j, far);
    }
    disc(cx, cy, 1, core);
    put(cx - 2, cy, core);
    put(cx + 2, cy, core);
    put(cx, cy - 2, core);
    put(cx, cy + 2, core);
  }

  /* 小星芒（弹珠里、画纸上、粉笔） */
  function smallStar(cx, cy, c, c2) {
    put(cx, cy, c);
    put(cx - 1, cy, c2 || c);
    put(cx + 1, cy, c2 || c);
    put(cx, cy - 1, c2 || c);
    put(cx, cy + 1, c2 || c);
  }

  /* ------------------------------------------------------------------ 山脊 */

  function ridgeTop(x, cfg, pan) {
    var u = (x + pan) * cfg.freq;
    var h =
      Math.sin(u + cfg.phase) * 0.62 +
      Math.sin(u * 2.17 + cfg.phase * 1.71) * 0.27 +
      Math.sin(u * 0.41 + 1.3) * 0.11;
    return Math.round(cfg.base - cfg.amp * h);
  }

  function drawRidge(cfg, pan, col, dy) {
    for (var x = 0; x < W; x++) {
      var top = ridgeTop(x, cfg, pan) + (dy || 0);
      for (var y = Math.max(0, top); y < H; y++) put(x, y, col);
    }
  }

  /* ------------------------------------------------------------------ 城市天际线 */

  function cityline(x0, x1, baseY, seed, col, winCol, pan) {
    var world = Math.floor((pan || 0) / 24);
    var x = x0 - (((pan || 0) % 24) + 24) % 24;
    var i = world;
    while (x < x1) {
      var w = 9 + Math.floor(hash2(i, 11, seed) * 15);
      var h = 12 + Math.floor(hash2(i, 23, seed) * 34);
      rect(x, baseY - h, w, h, col);
      for (var wy = baseY - h + 3; wy < baseY - 3; wy += 4) {
        for (var wx = x + 2; wx < x + w - 2; wx += 4) {
          if (hash2(i * 31 + wx, wy, seed + 5) > 0.84) put(wx, wy, winCol);
        }
      }
      x += w;
      i++;
    }
  }

  /* ------------------------------------------------------------------ 人物 */

  /* 人物：手绘精灵在 sprites.js 里，这里只做转发（保持 K.figure / K.backFigure 的调用习惯） */

  function figure(x, feetY, o) {
    window.MVSprites.figure(x, feetY, o);
  }

  function backFigure(x, topY, o) {
    window.MVSprites.backFigure(x, topY, o);
  }

  /* ------------------------------------------------------------------ 弹珠 */

  /* 玻璃弹珠：深色玻璃体 + 内部一条亮带 + 左上高光 + 右下反光弧 */
  function marble(cx, cy, r, o) {
    o = o || {};
    var hi = o.hi || PAL.light[0];
    var mid = o.mid || PAL.sky[4];
    var deep = o.deep || PAL.sky[2];
    var rim = o.rim || PAL.sky[5];
    var band = o.band || PAL.light[3];
    var sw = o.swirl || 0;
    for (var y = -r; y <= r; y++) {
      for (var x = -r; x <= r; x++) {
        var d2 = x * x + y * y;
        if (d2 > r * r) continue;
        var d = Math.sqrt(d2) / r;
        var u = (x * 0.8 + y * 0.6) / r;
        var v = (-x * 0.6 + y * 0.8) / r;
        var c = d > 0.9 ? rim : v > 0.35 ? deep : mid;
        var s = Math.sin(u * 2.6 + sw) * (1 - d * 0.55);
        if (d < 0.82 && s > 0.62) c = band;
        if (d < 0.82 && s < -0.78) c = deep;
        put(cx + x, cy + y, c);
      }
    }
    // 左上高光
    var hx = cx - Math.max(1, Math.round(r * 0.44));
    var hy = cy - Math.max(1, Math.round(r * 0.46));
    rect(hx, hy, 2, 2, hi);
    if (r >= 10) {
      put(hx - 1, hy + 1, hi);
      put(hx + 2, hy - 1, hi);
      put(hx + 1, hy + 2, hi);
    }
    // 右下反光弧
    for (var a = 0.25; a < 1.2; a += 0.08) {
      put(
        Math.round(cx + Math.cos(a) * (r - 2)),
        Math.round(cy + Math.sin(a) * (r - 2)),
        PAL.light[3]
      );
    }
  }

  /* 弹珠在桌面上的彩色焦散（加色） */
  function caustic(cx, cy, r, c, k) {
    for (var y = -r; y <= r; y++) {
      for (var x = -2 * r; x <= 2 * r; x++) {
        var d = (x * x) / (4 * r * r) + (y * y) / (r * r);
        if (d > 1) continue;
        var f = (1 - d) * (1 - d);
        addLightC(cx + x, cy + y, c, k * f);
      }
    }
  }

  /* ------------------------------------------------------------------ 光束与尘埃 */

  /* 斜向光带：只落在 bayer 阈值以下的像素上（有序抖动，而不是渐变） */
  function sunbeam(x0, y0, x1, y1, halfW, c, k, density) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len2 = dx * dx + dy * dy;
    var minX = Math.max(0, Math.min(x0, x1) - halfW);
    var maxX = Math.min(W - 1, Math.max(x0, x1) + halfW);
    var minY = Math.max(0, Math.min(y0, y1) - halfW);
    var maxY = Math.min(H - 1, Math.max(y0, y1) + halfW);
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var t = ((x - x0) * dx + (y - y0) * dy) / len2;
        if (t < 0 || t > 1) continue;
        var px = x0 + dx * t;
        var py = y0 + dy * t;
        var dist = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
        if (dist > halfW) continue;
        var f = 1 - dist / halfW;
        if (f * (density === undefined ? 1 : density) <= bayer(x, y)) continue;
        addLightC(x, y, c, k * f);
      }
    }
  }

  var DUST = [];
  (function () {
    var r = mulberry32(424242);
    for (var i = 0; i < 46; i++) {
      DUST.push({
        x: r() * W,
        y: r() * H,
        vx: -3 - r() * 5,
        vy: -2 - r() * 4,
        ph: r() * Math.PI * 2,
        b: 0.25 + r() * 0.55
      });
    }
  })();

  function dust(t, o) {
    o = o || {};
    var gain = o.gain === undefined ? 1 : o.gain;
    var c = o.c || PAL.light[0];
    var box = o.box; // {x0,y0,x1,y1} 可选：只在光束里画
    for (var i = 0; i < DUST.length; i++) {
      var p = DUST[i];
      var x = Math.round((((p.x + t * p.vx) % W) + W) % W);
      var y = Math.round((((p.y + t * p.vy) % H) + H) % H);
      if (box && (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1)) continue;
      var b = p.b * (0.55 + 0.45 * Math.sin(t * 1.7 + p.ph)) * gain;
      addLightC(x, y, c, b);
    }
  }

  /* ------------------------------------------------------------------ 粉笔字（黑板） */

  /* 逐字出现的粉笔标题：reveal = 已写出的字数（可带小数，最后一个字做擦入）。
   * s 为整数放大（2 = 24px 标题），chalky 让笔画带一点粉笔的断续。
   */
  function chalkText(str, x, y, c, reveal, seed, s, chalky) {
    s = s || 1;
    var cx = x;
    for (var i = 0; i < str.length; i++) {
      var g = L.glyph(str[i]);
      var k = reveal - i;
      if (k > 0) {
        var full = k >= 1;
        for (var gy = 0; gy < 12; gy++) {
          for (var gx = 0; gx < g.w; gx++) {
            if (!g.mask[gy * g.w + gx]) continue;
            if (!full && hash2(gx, gy, (seed || 7) + i * 97) > k) continue;
            if (chalky && hash2(gx, gy, (seed || 7) + i * 131 + 17) < 0.06) continue;
            for (var sy = 0; sy < s; sy++) {
              for (var sx = 0; sx < s; sx++) put(cx + gx * s + sx, y + gy * s + sy, c);
            }
          }
        }
      }
      cx += g.w * s;
    }
    return cx;
  }

  /* 手绘粉笔线：1px 线 + 固定种子的抖动，像粉笔擦过的痕迹 */
  function chalkLine(x0, y0, x1, y1, c, seed) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var n = Math.max(Math.abs(dx), Math.abs(dy));
    for (var i = 0; i <= n; i++) {
      var t = n === 0 ? 0 : i / n;
      var jx = Math.round(hash2(i, 3, seed) * 1.4 - 0.7);
      var jy = Math.round(hash2(i, 9, seed) * 1.4 - 0.7);
      put(Math.round(x0 + dx * t) + jx, Math.round(y0 + dy * t) + jy, c);
    }
  }

  /* 粉笔画的四角星（母题） */
  function chalkStar(cx, cy, r, c, progress) {
    var p = progress === undefined ? 1 : progress;
    if (p <= 0) return;
    var arm = Math.max(1, Math.round(r * p));
    for (var i = 0; i <= arm; i++) {
      put(cx - i, cy, c);
      put(cx + i, cy, c);
      put(cx, cy - i, c);
      put(cx, cy + i, c);
    }
    if (p >= 1) {
      var d = Math.max(1, Math.round(r * 0.4));
      for (var j = 1; j <= d; j++) {
        put(cx - j, cy - j, c);
        put(cx + j, cy - j, c);
        put(cx - j, cy + j, c);
        put(cx + j, cy + j, c);
      }
    }
  }

  window.MVKit = {
    skyBand: skyBand,
    skyBandSheared: skyBandSheared,
    skyRect: skyRect,
    wallBand: wallBand,
    mixRamp: mixRamp,
    cloud: cloud,
    starfield: starfield,
    bigStar: bigStar,
    smallStar: smallStar,
    ridgeTop: ridgeTop,
    drawRidge: drawRidge,
    cityline: cityline,
    figure: figure,
    backFigure: backFigure,
    marble: marble,
    caustic: caustic,
    sunbeam: sunbeam,
    dust: dust,
    chalkText: chalkText,
    chalkLine: chalkLine,
    chalkStar: chalkStar
  };
})();
