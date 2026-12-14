/* main.js — 镜头路由 + 歌词叠加 + 合成。
 *
 * frame = render(t, data)：同一 t 永远得到同一帧。
 * window.scene 在字体就绪后才暴露（render.mjs / still.mjs / check.mjs 都在等它）。
 */
(function () {
  'use strict';

  var L = window.MVLib;
  var S = window.MVShots;
  var MV = window.MV;
  var W = L.W;
  var H = L.H;
  var LIGHT_STEPS = 6;

  L.initPalette(MV.palette);
  L.initBeats(MV.beats, MV.downbeats);

  var canvas = null;
  var ctx = null;
  var image = null;

  function ensureCanvas() {
    if (ctx) return;
    canvas = document.getElementById('scene');
    if (!canvas) throw new Error('missing <canvas id="scene">');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    image = ctx.createImageData(W, H);
    for (var i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  }

  function shotAt(t) {
    var shots = MV.shots;
    for (var i = 0; i < shots.length; i++) {
      if (t >= shots[i].start && t < shots[i].end) return shots[i];
    }
    return t < shots[0].start ? shots[0] : shots[shots.length - 1];
  }

  function shotIndexAt(t) {
    var shots = MV.shots;
    for (var i = 0; i < shots.length; i++) {
      if (t >= shots[i].start && t < shots[i].end) return i;
    }
    return t < shots[0].start ? 0 : shots.length - 1;
  }

  function renderShot(shot, t, buf) {
    var fn = S[shot.scene];
    if (!fn) throw new Error('unknown scene: ' + shot.scene);
    L.useBuffer(buf);
    L.clearLight();
    fn(t, t - shot.start, shot);
  }

  /* 转场：把 buffer1 按遮罩合进 buffer0 */
  function mixFromBuffer1(maskFn) {
    var A = L.BUFS[0];
    var B = L.BUFS[1];
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        if (!maskFn(x, y)) continue;
        var i = (y * W + x) * 3;
        A.color[i] = B.color[i];
        A.color[i + 1] = B.color[i + 1];
        A.color[i + 2] = B.color[i + 2];
        A.light[i] = B.light[i];
        A.light[i + 1] = B.light[i + 1];
        A.light[i + 2] = B.light[i + 2];
      }
    }
  }

  function applyTransition(shot, t) {
    var tr = shot.transition;
    if (!tr || !tr.type || tr.type === 'cut') return;
    var dur = tr.dur || 0.5;
    var p = (t - shot.start) / dur;
    if (p <= 0 || p >= 1) return;
    var idx = shotIndexAt(t);
    if (idx === 0) return;
    var prev = MV.shots[idx - 1];
    renderShot(prev, t, 1);
    L.useBuffer(0);
    if (tr.type === 'dither') {
      mixFromBuffer1(function (x, y) {
        return p > L.bayer(x, y);
      });
    } else if (tr.type === 'wipe') {
      mixFromBuffer1(function (x, y) {
        var e = (x + y * 0.5) / (W + H * 0.5);
        return e < p - 0.06 ? true : e < p + 0.06 ? p * 1.0 > L.bayer(x, y) : false;
      });
    }
  }

  /* ------------------------------------------------------------------ 歌词 */

  /* 当前显示哪一行：正在唱的行优先，其次是即将开始的（提前 lead 秒出现），最后是刚唱完的。
   * 不能只取"最后一个在窗口里的行"——相邻两行的 lead/tail 会重叠，后一行会把前一行顶掉。 */
  function lineAt(t) {
    var lines = MV.lyrics || [];
    var cur = null;
    var pre = null;
    var post = null;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (!ln.text) continue;
      var lead = ln.lead === undefined ? 0.35 : ln.lead;
      var tail = ln.tail === undefined ? 0.5 : ln.tail;
      if (t >= ln.start && t <= ln.end) cur = ln;
      else if (t >= ln.start - lead && t < ln.start) pre = ln;
      else if (t > ln.end && t <= ln.end + tail) post = ln;
    }
    return cur || pre || post;
  }

  function charTimes(ln) {
    var chars = [];
    var n = ln.text.length;
    if (ln.words && ln.words.length) {
      for (var i = 0; i < ln.words.length; i++) {
        var w = ln.words[i];
        var text = w.text;
        var parts = text.length;
        for (var k = 0; k < parts; k++) {
          chars.push({
            start: w.start + ((w.end - w.start) * k) / parts,
            end: w.start + ((w.end - w.start) * (k + 1)) / parts
          });
        }
      }
    }
    while (chars.length < n) {
      var i2 = chars.length;
      chars.push({
        start: ln.start + ((ln.end - ln.start) * i2) / n,
        end: ln.start + ((ln.end - ln.start) * (i2 + 1)) / n
      });
    }
    return chars;
  }

  function drawLyrics(t, shot) {
    var ln = lineAt(t);
    if (!ln) return;
    var text = ln.text;
    var w = L.textWidth(text);
    var x = Math.round((W - w) / 2);
    var ty = shot && shot.text && shot.text.y;
    var y = ty === undefined ? (ln.y === undefined ? 158 : ln.y) : ty;
    var times = charTimes(ln);
    var outline = L.PAL.night[0];
    var dim = ln.dim || L.PAL.sky[5];
    var lit = ln.lit || L.PAL.light[0];

    var cx = x;
    for (var i = 0; i < text.length; i++) {
      var g = L.glyph(text[i]);
      var p = (t - times[i].start) / Math.max(0.001, times[i].end - times[i].start);
      if (p < 0) p = 0;
      if (p > 1) p = 1;
      var split = Math.round(g.w * p);
      // 描边
      for (var gy = 0; gy < 12; gy++) {
        for (var gx = 0; gx < g.w; gx++) {
          if (!g.mask[gy * g.w + gx]) continue;
          for (var oy = -1; oy <= 1; oy++) {
            for (var ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oy === 0) continue;
              L.put(cx + gx + ox, y + gy + oy, outline);
            }
          }
        }
      }
      for (var gy2 = 0; gy2 < 12; gy2++) {
        for (var gx2 = 0; gx2 < g.w; gx2++) {
          if (!g.mask[gy2 * g.w + gx2]) continue;
          L.put(cx + gx2, y + gy2, gx2 < split ? lit : dim);
        }
      }
      cx += g.w;
    }
  }

  /* ------------------------------------------------------------------ render */

  function renderAt(t, opts) {
    ensureCanvas();
    var time = Math.max(0, Math.min(t, MV.duration));
    var withLight = !(opts && opts.light === false);
    var withText = !(opts && opts.text === false);

    var shot = shotAt(time);
    renderShot(shot, time, 0);
    applyTransition(shot, time);
    L.useBuffer(0);
    if (withText && shot.text !== null) drawLyrics(time, shot);

    var A = L.BUFS[0];
    var data = image.data;
    for (var y = 0, i = 0, j = 0; y < H; y++) {
      for (var x = 0; x < W; x++, i++, j += 4) {
        var k = i * 3;
        var r = A.color[k];
        var g = A.color[k + 1];
        var b = A.color[k + 2];
        if (withLight) {
          var lr = A.light[k];
          var lg = A.light[k + 1];
          var lb = A.light[k + 2];
          if (lr > 0 || lg > 0 || lb > 0) {
            // 加色光先按 Bayer8 量化成 LIGHT_STEPS 级，再加回底色：
            // 光晕是抖动出来的色阶，不是平滑渐变。
            var q = L.bayer(x, y);
            r += (Math.floor(lr * LIGHT_STEPS + q) / LIGHT_STEPS) * 255;
            g += (Math.floor(lg * LIGHT_STEPS + q) / LIGHT_STEPS) * 255;
            b += (Math.floor(lb * LIGHT_STEPS + q) / LIGHT_STEPS) * 255;
          }
        }
        data[j] = r;
        data[j + 1] = g;
        data[j + 2] = b;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function boot() {
    window.scene = {
      W: W,
      H: H,
      duration: MV.duration,
      palette: MV.palette,
      shots: MV.shots,
      renderAt: renderAt
    };
  }

  /* 字体就绪后才暴露 scene：字形遮罩是 4x 超采样后取格心，字体没加载就全错 */
  if (document.fonts && document.fonts.load) {
    document.fonts
      .load('48px "Ark Pixel 12"', '夜空中最亮的星')
      .then(boot, function (err) {
        console.error('pixel font failed to load: ' + err);
        boot();
      });
  } else {
    boot();
  }
})();
