/* shots.js — 每个镜头一个 render(t)。
 * 约定：函数签名 (t, lt, shot)；t 为全曲时间，lt 为镜头内时间，shot 为 storyboard 条目。
 * 只写 color / light 两个缓冲，不做任何跨帧状态。
 */
(function () {
  'use strict';

  var L = window.MVLib;
  var K = window.MVKit;
  var PAL = L.PAL;
  var W = L.W;
  var H = L.H;
  var put = L.put;
  var rect = L.rect;
  var hline = L.hline;
  var vline = L.vline;
  var line = L.line;
  var disc = L.disc;
  var addLight = L.addLight;
  var addLightC = L.addLightC;
  var addLightDisc = L.addLightDisc;
  var bayer = L.bayer;
  var ditherRamp = L.ditherRamp;
  var hash2 = L.hash2;

  function P(shot, key, fallback) {
    var p = shot && shot.params;
    if (p && p[key] !== undefined) return p[key];
    return fallback;
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  /* ------------------------------------------------------------------ 黑板 */

  function boardBase(mode, dy) {
    var night = mode === 'night';
    var o = dy || 0; // 整块黑板上下平移（片尾要让出歌词安全区）
    K.wallBand(0, H, night ? PAL.sky[1] : PAL.dusk[5], night ? PAL.sky[0] : PAL.dusk[4]);
    rect(6, 5 + o, 308, 152, PAL.room[3]); // 木框
    rect(8, 7 + o, 304, 148, PAL.ground[3]); // 框内沿
    rect(9, 8 + o, 302, 146, PAL.room[1]); // 板面
    for (var y = 11 + o; y < 151 + o; y++) {
      for (var x = 12; x < 308; x++) {
        var n = hash2(x >> 3, (y - o) >> 1, 91);
        if (n > 0.975) put(x, y, PAL.room[2]);
        else if (n < 0.008) put(x, y, PAL.room[0]);
      }
    }
    rect(6, 157 + o, 308, 4, PAL.room[3]); // 粉笔槽
    rect(6, 161 + o, 308, 1, PAL.ground[2]);
    rect(34, 154 + o, 10, 3, PAL.light[0]);
    rect(50, 154 + o, 7, 3, PAL.accent[1]);
    rect(62, 154 + o, 9, 3, PAL.accent[0]);
    rect(268, 149 + o, 22, 8, PAL.ground[1]); // 板擦
    rect(268, 149 + o, 22, 2, PAL.ground[3]);
  }

  function chalkKid(fx, fy) {
    rect(fx + 2, fy - 12, 4, 4, PAL.light[0]);
    rect(fx + 1, fy - 8, 6, 6, PAL.light[0]);
    rect(fx + 1, fy - 8, 6, 1, PAL.accent[0]);
    rect(fx, fy - 6, 1, 3, PAL.light[0]);
    rect(fx + 7, fy - 6, 1, 3, PAL.light[0]);
    rect(fx + 1, fy - 2, 2, 2, PAL.light[0]);
    rect(fx + 5, fy - 2, 2, 2, PAL.light[0]);
  }

  function blackboard(t, lt, shot) {
    var mode = P(shot, 'mode', 'dusk');
    boardBase(mode);

    var chalk = PAL.light[0];
    var titleT = P(shot, 'titleAt', 0);
    var starT = P(shot, 'starAt', 0);
    var drawT = P(shot, 'drawAt', 0);
    var glow = P(shot, 'glow', 0);

    // 标题：2 倍粉笔字，逐字写出
    var reveal = titleT < 0 ? 0 : clamp01((lt - titleT) / 3.4) * 7;
    if (P(shot, 'title', true) && reveal > 0) {
      K.chalkText('夜空中最亮的星', 76, 20, chalk, reveal, 11, 2, true);
    }

    // 粉笔星（母题）
    var sp = starT < 0 ? 0 : clamp01((lt - starT) / 1.6);
    if (sp > 0) {
      K.chalkStar(252, 68, 15, chalk, sp);
      if (sp >= 1) {
        K.smallStar(214, 40, chalk, chalk);
        K.smallStar(288, 44, chalk, chalk);
        K.smallStar(232, 100, chalk, chalk);
      }
    }

    // 孩子的粉笔画：地平线 + 戴围巾的小人 + 几颗星
    var dp = drawT < 0 ? 0 : clamp01((lt - drawT) / 2.4);
    if (dp > 0) {
      K.chalkLine(56, 128, Math.round(56 + 208 * dp), 128, chalk, 5);
      if (dp > 0.45) {
        var fp = clamp01((dp - 0.45) / 0.55);
        if (fp > 0.15) chalkKid(148, 127);
        if (fp > 0.5) {
          K.smallStar(96, 100, chalk, chalk);
          K.smallStar(124, 78, chalk, chalk);
          K.smallStar(198, 90, chalk, chalk);
          K.smallStar(238, 112, chalk, chalk);
        }
      }
    }

    if (glow > 0) {
      var tw = 0.75 + 0.25 * Math.sin(t * 3.1);
      addLightDisc(252, 68, 30, PAL.light[1], 0.5 * glow * tw);
      addLightDisc(252, 68, 12, PAL.light[0], 0.55 * glow);
      for (var i = 1; i <= Math.round(16 * glow); i++) {
        addLightC(252 + i, 68, PAL.light[0], 0.35 * glow);
        addLightC(252 - i, 68, PAL.light[0], 0.35 * glow);
        addLightC(252, 68 + i, PAL.light[0], 0.35 * glow);
        addLightC(252, 68 - i, PAL.light[0], 0.35 * glow);
      }
    }

    K.dust(t, { gain: mode === 'night' ? 0.5 : 0.8, c: PAL.light[0] });
  }

  /* ------------------------------------------------------------------ 教室 */

  function classroom(t, lt, shot) {
    var night = P(shot, 'mode', 'dusk') === 'night';
    var pan = Math.round(L.beatPos(t) * P(shot, 'pan', 0));
    var frame = night ? PAL.sky[3] : PAL.room[3];

    K.wallBand(0, 96, night ? PAL.sky[2] : PAL.light[0], night ? PAL.sky[1] : PAL.dusk[6]);
    K.wallBand(96, 118, night ? PAL.sky[1] : PAL.room[2], night ? PAL.sky[0] : PAL.room[1]);
    hline(0, 95, W, frame);

    for (var fy = 118; fy < H; fy++) {
      var ff = 2.7 - ((fy - 118) / 62) * 1.3;
      for (var fx = 0; fx < W; fx++) put(fx, fy, ditherRamp(PAL.ground, ff, fx, fy));
    }

    // 横幅
    rect(96, 4, 128, 15, PAL.accent[0]);
    rect(96, 19, 128, 1, PAL.ground[2]);
    L.drawText('好好学习天天向上', 112, 6, PAL.light[1], null);

    // 黑板
    rect(94, 24, 132, 62, PAL.room[3]);
    rect(97, 27, 126, 56, PAL.room[1]);
    for (var by = 29; by < 81; by++) {
      for (var bx = 99; bx < 221; bx++) {
        if (hash2(bx >> 3, by >> 1, 33) > 0.95) put(bx, by, PAL.room[2]);
      }
    }
    L.drawText('夜空中最亮的星', 118, 34, PAL.light[0], null);
    K.chalkStar(204, 46, 7, PAL.light[0], 1);
    K.smallStar(190, 64, PAL.light[0], PAL.light[0]);
    K.smallStar(212, 68, PAL.light[0], PAL.light[0]);
    rect(94, 86, 132, 3, PAL.room[3]);
    rect(120, 84, 8, 2, PAL.light[0]);
    rect(132, 84, 6, 2, PAL.accent[1]);

    // 两扇窗
    var winSky = night ? PAL.sky : PAL.dusk;
    for (var wi = 0; wi < 2; wi++) {
      var wx = wi === 0 ? 12 : 248;
      rect(wx - 2, 24, 64, 64, frame);
      K.skyRect(winSky, wx, wx + 60, 26, 86, night ? 1.2 : 0.6, night ? 4.6 : 5.6, 1);
      for (var x = wx; x < wx + 60; x++) {
        var top = 78 - Math.round(4 * Math.sin((x + wi * 40) * 0.11) + 2 * Math.sin(x * 0.31));
        for (var y = top; y < 86; y++) put(x, y, night ? PAL.night[2] : PAL.ground[2]);
      }
      rect(wx + 29, 26, 2, 60, frame);
      rect(wx, 55, 60, 2, frame);
      if (night) {
        for (var s = 0; s < 6; s++) {
          var sx = wx + 3 + Math.floor(hash2(s, wi, 17) * 54);
          var sy = 30 + Math.floor(hash2(s, wi, 29) * 20);
          var tw = 0.5 + 0.5 * Math.sin(t * 2 + s);
          addLight(sx, sy, 0.5 * tw, 0.55 * tw, 0.75 * tw);
        }
      } else {
        addLightDisc(wx + 30, 56, 28, PAL.light[1], 0.22);
      }
    }

    // 课桌三排（近大远小）
    var rows = [
      { y: 124, w: 38, h: 3, xs: [18, 70, 122, 174, 226, 278] },
      { y: 140, w: 50, h: 4, xs: [2, 66, 130, 194, 258] },
      { y: 160, w: 66, h: 5, xs: [-22, 60, 142, 224] }
    ];
    var kid = P(shot, 'kid', true);
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var k = 0; k < row.xs.length; k++) {
        var x0 = row.xs[k] + (r === 0 ? pan : 0);
        rect(x0, row.y, row.w, row.h, PAL.room[3]);
        hline(x0, row.y + row.h - 1, row.w, PAL.ground[3]);
        rect(x0 + 2, row.y + row.h, row.w - 4, 3 + r, PAL.ground[2]);
        rect(x0 + 3, row.y + row.h + 3 + r, 2, 7 + r * 2, PAL.ground[1]);
        rect(x0 + row.w - 5, row.y + row.h + 3 + r, 2, 7 + r * 2, PAL.ground[1]);
      }
      if (r === 1 && kid) {
        K.backFigure(150, 124, { size: 'S', rim: PAL.light[1] });
      }
    }

    if (!night) {
      // 光斑随时间在课桌上慢慢移动（下午在走）
      K.sunbeam(44, 52, 200 + Math.round(lt), 178, 30, PAL.light[1], 0.62, 0.95);
      K.dust(t, { gain: 0.9, c: PAL.light[0] });
    } else {
      K.sunbeam(278, 52, 150 - Math.round(lt), 178, 26, PAL.light[3], 0.26, 0.8);
      K.dust(t, { gain: 0.5, c: PAL.light[3] });
      var g = P(shot, 'glow', 0.6);
      var tw = 0.75 + 0.25 * Math.sin(t * 3.1);
      addLightDisc(204, 46, 24, PAL.light[1], 0.45 * g * tw);
      // 长大后的他回到教室
      if (P(shot, 'adult', true)) {
        K.figure(252, 156, {
          size: 'S',
          adult: true,
          look: -1,
          rim: PAL.light[3],
          rimDir: -1
        });
      }
    }
  }

  /* ------------------------------------------------------------------ 窗边 */

  function windowShot(t, lt, shot) {
    var night = P(shot, 'mode', 'dusk') === 'night';
    var starAt = P(shot, 'starAt', 0);
    var sg = P(shot, 'starGain', 1);
    var frame = night ? PAL.night[3] : PAL.room[3];

    rect(0, 0, W, H, night ? PAL.night[2] : PAL.ground[2]);
    hline(0, 0, W, night ? PAL.night[1] : PAL.ground[1]);

    var x0 = 92;
    var x1 = 228;
    var y0 = 14;
    var y1 = 116;
    rect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8, frame);
    K.skyRect(night ? PAL.sky : PAL.dusk, x0, x1, y0, y1, night ? 0.5 : 0.3, night ? 5.2 : 6.0, night ? 1.3 : 1.1);

    for (var x = x0; x < x1; x++) {
      var top = 98 - Math.round(7 * Math.sin(x * 0.045 + 1.2) + 3 * Math.sin(x * 0.19));
      for (var y = top; y < y1; y++) put(x, y, night ? PAL.night[1] : PAL.ground[2]);
      if (hash2(x, 5, 71) > 0.86) {
        var th = 5 + Math.floor(hash2(x, 9, 72) * 8);
        for (var ty = 0; ty < th; ty++) put(x, top - ty, night ? PAL.night[0] : PAL.ground[1]);
      }
    }

    for (var i = 0; i < 34; i++) {
      var sx = x0 + 2 + Math.floor(hash2(i, 1, 55) * (x1 - x0 - 4));
      var sy = y0 + 2 + Math.floor(hash2(i, 2, 56) * 60);
      var tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7);
      var v = (0.25 + 0.6 * hash2(i, 3, 57)) * tw * sg;
      addLight(sx, sy, v * 0.6, v * 0.66, v * 0.9);
    }

    var sp = clamp01((lt - starAt) / 1.2);
    if (sp > 0) K.bigStar(196, 40, t, { bright: sp, ray: 9, halo: 26, pulse: L.pulse(t, 2) });

    rect(158, y0, 4, y1 - y0, frame);
    rect(x0, 64, x1 - x0, 4, frame);
    rect(x0 - 10, y1 + 4, x1 - x0 + 20, 6, frame);
    rect(x0 - 10, y1 + 10, x1 - x0 + 20, 2, PAL.ground[3]);

    // 窗帘
    var cur = night ? PAL.sky[3] : PAL.dusk[3];
    var cur2 = night ? PAL.sky[2] : PAL.dusk[2];
    for (var cx = 0; cx < 16; cx++) {
      var fold = cx % 4 < 2 ? cur : cur2;
      var len = 120 - Math.round(3 * Math.sin(cx * 0.9));
      vline(x0 - 18 + cx, 8, len, fold);
      vline(x1 + 2 + cx, 8, len, fold);
    }
    rect(x0 - 22, 6, x1 - x0 + 44, 3, frame);

    // 孩子的背影
    K.backFigure(150, 118, { size: 'L', rim: PAL.light[1] });

    addLightDisc(160, 70, 90, night ? PAL.light[3] : PAL.light[1], night ? 0.12 : 0.16);
    K.sunbeam(196, 40, 150, 178, 22, night ? PAL.light[3] : PAL.light[1], night ? 0.3 : 0.42, 0.8);
    K.dust(t, { gain: 0.6, c: PAL.light[0] });
  }

  /* ------------------------------------------------------------------ 屋顶 */

  function rooftop(t, lt, shot) {
    var pan = Math.round(L.beatPos(t) * P(shot, 'pan', 2));
    var who = P(shot, 'who', 'kid');
    var bright = P(shot, 'bright', 1);
    var rim = PAL.light[3];

    K.skyBand(PAL.sky, 0, 126, 0.2, 5.2, 1.3);
    K.starfield(t, { maxY: 112, gain: 1.0, ox: pan });
    K.bigStar(240, 32, t, { bright: bright, ray: 11, halo: 34, pulse: L.pulse(t, 2) });

    K.cityline(0, W, 126, 7, PAL.night[2], PAL.accent[1], pan * 2);
    K.cityline(0, W, 126, 19, PAL.night[1], PAL.light[1], pan * 4);

    // 女儿墙：顶沿被星光打亮
    rect(0, 126, W, 9, PAL.night[3]);
    hline(0, 125, W, PAL.light[3]);
    hline(0, 135, W, PAL.night[0]);
    for (var y = 136; y < H; y++) {
      var f = 1.7 - ((y - 136) / 44) * 1.2;
      for (var x = 0; x < W; x++) put(x, y, ditherRamp(PAL.night, f, x, y));
    }
    for (var gx = -((pan * 6) % 40); gx < W; gx += 40) vline(gx, 136, 44, PAL.night[0]);
    hline(0, 158, W, PAL.night[0]);

    // 水箱与天线
    rect(18, 96, 34, 30, PAL.night[2]);
    rect(18, 94, 34, 2, PAL.night[3]);
    rect(32, 88, 6, 6, PAL.night[2]);
    rect(24, 126, 3, 10, PAL.night[1]);
    rect(43, 126, 3, 10, PAL.night[1]);
    vline(292, 86, 40, PAL.night[2]);
    hline(286, 92, 13, PAL.night[2]);
    hline(288, 98, 9, PAL.night[2]);

    var step = Math.floor(t * 12) % 4;
    var F = 152; // 脚底
    var bob = step % 2;
    if (who === 'kid') {
      K.figure(146, F, { size: 'L', look: 1, bob: bob, rim: rim });
    } else if (who === 'friend') {
      K.figure(146, F, { size: 'L', look: 1, bob: bob, rim: rim });
      var fade = P(shot, 'friendFade', 0);
      if (fade < 1) {
        // 同行的人化作星光：同一个精灵，染成星光色并按 Bayer 抖动淡出
        K.figure(100, F, {
          size: 'L',
          look: 1,
          bob: (step + 2) % 2,
          rim: PAL.light[0],
          tint: PAL.light[3],
          ghost: fade
        });
        for (var i = 0; i < 40; i++) {
          var px = 98 + Math.floor(hash2(i, 1, 301) * 22);
          var py = 108 + Math.floor(hash2(i, 2, 302) * 44);
          if (hash2(i, 3, 303) < fade) addLightC(px, py, PAL.light[0], 0.55);
        }
      }
    } else if (who === 'adult') {
      K.figure(146, F, { size: 'L', adult: true, look: 1, bob: bob, rim: rim });
    } else if (who === 'both') {
      K.figure(132, F, { size: 'L', look: 1, bob: bob, rim: rim });
      K.figure(182, F, { size: 'L', adult: true, look: 1, bob: (step + 2) % 2, rim: rim });
    }
  }

  /* ------------------------------------------------------------------ 弹珠 */

  function marbleShot(t, lt, shot) {
    var pulse = L.pulse(t, 2);

    for (var y = 0; y < H; y++) {
      var f = 3.3 - (y / H) * 1.1;
      for (var x = 0; x < W; x++) put(x, y, ditherRamp(PAL.ground, f, x, y));
    }
    for (var g = 0; g < 22; g++) {
      var gy = 6 + Math.floor(hash2(g, 1, 61) * 168);
      var gx = Math.floor(hash2(g, 2, 62) * 260);
      var gl = 20 + Math.floor(hash2(g, 3, 63) * 60);
      hline(gx, gy, gl, PAL.ground[2]);
    }

    // 画纸
    var px = 156;
    var py = 16;
    var pw = 136;
    var ph = 100;
    rect(px + 3, py + 3, pw, ph, PAL.ground[1]);
    rect(px, py, pw, ph, PAL.light[0]);
    rect(px, py, pw, 1, PAL.dusk[6]);
    K.chalkLine(px + 14, py + 74, px + pw - 14, py + 74, PAL.accent[1], 3);
    rect(px + 30, py + 62, 4, 4, PAL.accent[0]);
    rect(px + 29, py + 66, 6, 6, PAL.accent[0]);
    rect(px + 29, py + 66, 6, 1, PAL.accent[1]);
    rect(px + 28, py + 68, 1, 3, PAL.accent[0]);
    rect(px + 35, py + 68, 1, 3, PAL.accent[0]);
    rect(px + 29, py + 72, 2, 2, PAL.accent[0]);
    rect(px + 33, py + 72, 2, 2, PAL.accent[0]);
    K.chalkStar(px + 96, py + 30, 9, PAL.accent[1], 1);
    K.smallStar(px + 58, py + 22, PAL.sky[5], PAL.sky[5]);
    K.smallStar(px + 118, py + 54, PAL.sky[5], PAL.sky[5]);
    K.smallStar(px + 74, py + 50, PAL.accent[0], PAL.accent[0]);

    // 弹珠
    var mx = 92;
    var my = 112;
    var r = 22;
    for (var sy = -4; sy <= 4; sy++) {
      for (var sx = -r - 8; sx <= r + 10; sx++) {
        if ((sx * sx) / ((r + 9) * (r + 9)) + (sy * sy) / 20 > 1) continue;
        if (bayer(mx + sx, my + r - 1 + sy) < 0.6) put(mx + sx, my + r - 1 + sy, PAL.ground[0]);
      }
    }
    K.caustic(mx + 30, my + 16, 16, PAL.light[3], 0.5 + 0.2 * pulse);
    K.caustic(mx + 24, my + 12, 9, PAL.light[0], 0.4);
    K.marble(mx, my, r, { swirl: t * 0.8 });
    K.bigStar(mx + 2, my - 1, t, {
      bright: 1,
      ray: 8,
      halo: 0,
      pulse: pulse,
      core: PAL.light[0],
      near: PAL.light[0],
      far: PAL.light[1]
    });

    // 蜡笔
    var crayons = [
      { x: 30, y: 38, c: PAL.accent[0], len: 26 },
      { x: 42, y: 50, c: PAL.accent[1], len: 22 },
      { x: 26, y: 62, c: PAL.sky[5], len: 24 }
    ];
    for (var i = 0; i < crayons.length; i++) {
      var cr = crayons[i];
      rect(cr.x, cr.y, cr.len, 5, cr.c);
      rect(cr.x + cr.len, cr.y + 1, 3, 3, cr.c);
      rect(cr.x - 2, cr.y + 1, 2, 3, PAL.light[0]);
      hline(cr.x, cr.y + 4, cr.len, PAL.ground[2]);
    }
    // 铅笔
    rect(196, 140, 74, 4, PAL.accent[1]);
    rect(270, 140, 6, 4, PAL.light[0]);
    rect(276, 141, 2, 2, PAL.ground[1]);
    rect(190, 140, 6, 4, PAL.accent[0]);
    hline(196, 143, 74, PAL.ground[2]);
    // 橡皮
    rect(24, 150, 20, 10, PAL.light[0]);
    rect(24, 154, 20, 2, PAL.sky[5]);

    K.sunbeam(300, 0, 120, 150, 22, PAL.light[3], 0.22, 0.7);
    K.dust(t, { gain: 0.5, c: PAL.light[0] });
  }

  /* ------------------------------------------------------------------ 奔跑 */

  function fieldrun(t, lt, shot) {
    var pan = Math.round(L.beatPos(t) * P(shot, 'pan', 8));
    var reach = P(shot, 'reach', 0);
    var ramp = K.mixRamp([PAL.sky[1], PAL.sky[2], PAL.sky[3]], PAL.dusk);

    K.skyBand(ramp, 0, 124, 0, 9.2, 1.15);
    K.starfield(t, { maxY: 56, gain: 0.9, ox: pan >> 2 });
    K.bigStar(252, 28, t, { bright: 1, ray: 12, halo: 36, pulse: L.pulse(t, 2) });

    var FAR = { base: 110, amp: 10, freq: 0.021, phase: 0.6 };
    var NEAR = { base: 130, amp: 7, freq: 0.017, phase: 2.4 };
    var FORE = { base: 154, amp: 5, freq: 0.013, phase: 4.1 };
    K.drawRidge(FAR, pan >> 2, PAL.dusk[2]);
    K.drawRidge(NEAR, pan >> 1, PAL.ground[3]);

    var step = Math.floor(t * 12) % 4;
    var kx = 96;
    var feet = K.ridgeTop(kx, NEAR, pan >> 1) + 1;
    K.figure(kx, feet, {
      size: 'S',
      pose: reach > 0.5 ? 'reach' : 'walk',
      step: step,
      bob: step % 2,
      look: 1,
      rim: PAL.light[1]
    });

    K.drawRidge(FORE, pan, PAL.ground[2]);
    for (var i = 0; i < 60; i++) {
      var gx = (Math.floor(hash2(i, 1, 81) * 400) - (pan % 400) + 400) % 400 - 40;
      var gh = 1 + Math.floor(hash2(i, 2, 82) * 3);
      var top = K.ridgeTop(gx, FORE, pan);
      for (var k = 0; k < gh; k++) put(gx, top - 1 - k, PAL.ground[1]);
    }
    // 野花
    for (var fl = 0; fl < 26; fl++) {
      var fx = (Math.floor(hash2(fl, 1, 91) * 400) - (pan % 400) + 400) % 400 - 40;
      var ftop = K.ridgeTop(fx, FORE, pan);
      var fc = hash2(fl, 2, 92) > 0.5 ? PAL.accent[1] : PAL.light[0];
      put(fx, ftop - 1, fc);
      if (hash2(fl, 3, 93) > 0.6) put(fx, ftop - 2, PAL.accent[0]);
    }
    // 扬起的草屑
    for (var d = 0; d < 8; d++) {
      var dx = kx - 6 - d * 5 - (step % 2) * 2;
      var dy = feet - 2 - Math.floor(hash2(d, step, 83) * 6);
      if (hash2(d, step, 84) > 0.4) put(dx, dy, PAL.ground[2]);
    }
  }

  /* ------------------------------------------------------------------ 迷路 */

  function lost(t, lt, shot) {
    var pan = Math.round(L.beatPos(t) * P(shot, 'pan', 4));
    var gl = P(shot, 'glow', 0.35);
    L.clearColor(PAL.sky[0]);

    // 树冠：留一个缺口给那颗星
    for (var x = 0; x < W; x++) {
      var h = 20 + Math.round(8 * Math.sin(x * 0.05 + 1) + 5 * Math.sin(x * 0.13));
      if (Math.abs(x - 240) < 24) h = Math.min(h, 6);
      for (var y = 0; y < h; y++) put(x, y, PAL.night[0]);
    }

    var layers = [
      { col: PAL.sky[1], w: 5, gap: 34, seed: 11, base: 150, h: 60 },
      { col: PAL.night[2], w: 8, gap: 52, seed: 23, base: 168, h: 90 },
      { col: PAL.night[0], w: 13, gap: 84, seed: 37, base: 180, h: 120 }
    ];
    for (var l = 0; l < layers.length; l++) {
      var ly = layers[l];
      var off = ((pan * (l + 1)) / 2) % ly.gap;
      for (var tx0 = -off - ly.gap; tx0 < W + ly.gap; tx0 += ly.gap) {
        var idx = Math.round((tx0 + off + (pan * (l + 1)) / 2) / ly.gap);
        var jx = Math.floor(hash2(idx, l, ly.seed) * 12);
        var tx = Math.round(tx0 + jx);
        var th = ly.h + Math.floor(hash2(idx, 2, ly.seed) * 20);
        rect(tx, ly.base - th, ly.w, th, ly.col);
        var by = ly.base - th + 18 + Math.floor(hash2(idx, 3, ly.seed) * 30);
        var dir = hash2(idx, 4, ly.seed) > 0.5 ? 1 : -1;
        line(tx + (dir > 0 ? ly.w : -1), by, tx + (dir > 0 ? ly.w + 12 : -13), by - 8, ly.col);
      }
    }

    // 地面雾
    for (var y2 = 140; y2 < H; y2++) {
      var f = ((y2 - 140) / 40) * 1.1;
      for (var x2 = 0; x2 < W; x2++) {
        if (f > bayer(x2, y2)) put(x2, y2, PAL.sky[1]);
      }
    }

    // 被树遮住的星：只剩一团微光，从树冠缺口里漏下来
    addLightDisc(240, 30, 40, PAL.light[3], 0.5 * gl);
    addLightDisc(240, 30, 14, PAL.light[0], 0.55 * gl);
    K.bigStar(240, 26, t, {
      bright: 0.25 + 0.5 * gl,
      ray: 6,
      halo: 0,
      pulse: L.pulse(t, 2),
      core: PAL.light[0],
      near: PAL.light[1],
      far: PAL.light[2]
    });

    // 萤火
    for (var i = 0; i < 10; i++) {
      var fx = Math.floor(hash2(i, 1, 501) * W);
      var fy = 92 + Math.floor(hash2(i, 2, 502) * 66);
      var tw = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.1);
      if (tw > 0.72) addLightC(fx + Math.round(Math.sin(t * 0.7 + i) * 3), fy, PAL.light[1], 0.5);
    }

    var step = Math.floor(t * 12) % 4;
    K.figure(120, 152, {
      size: 'S',
      pose: 'walk',
      step: step,
      bob: step % 2,
      look: 1,
      rim: PAL.light[0]
    });
  }

  /* ------------------------------------------------------------------ 光路（副歌主镜头） */

  function lightpath(t, lt, shot) {
    var road = [PAL.night[2], PAL.light[2], PAL.light[1], PAL.light[0]];
    var reveal = P(shot, 'revealAt', 0);
    var rp = clamp01((lt - reveal) / 2.2);
    var pulse = L.pulse(t, 2);
    var horizon = 112;

    K.skyBand(PAL.sky, 0, horizon, 0.2, 5.8, 1.25);
    K.starfield(t, { maxY: horizon - 6, gain: 1.25 });

    var burst = clamp01((lt - reveal) / 0.6);
    K.bigStar(160, 30, t, {
      bright: 0.4 + 0.6 * burst,
      ray: Math.round(10 + 14 * burst * (0.7 + 0.3 * pulse)),
      halo: Math.round(30 + 22 * burst),
      pulse: pulse
    });
    for (var i = 0; i < 26; i++) {
      var ang = hash2(i, 1, 401) * Math.PI * 2;
      var sp = 14 + hash2(i, 2, 402) * 34;
      var life = (t * 0.6 + hash2(i, 3, 403)) % 1;
      var sx = Math.round(160 + Math.cos(ang) * sp * life * 4);
      var sy = Math.round(30 + Math.sin(ang) * sp * life * 2.4);
      addLightC(sx, sy, PAL.light[0], 0.6 * (1 - life) * burst);
    }

    // 地面：中间略亮，两侧沉下去
    for (var y = horizon; y < H; y++) {
      var k = (y - horizon) / (H - horizon);
      for (var x = 0; x < W; x++) {
        var d = Math.abs(x - 160) / (10 + k * 130);
        var f = 1.3 - k * 0.8 - (d > 1 ? 0.5 : 0);
        put(x, y, ditherRamp(PAL.night, Math.max(0, f), x, y));
      }
    }

    // 光路：自下而上铺开，透视收窄，边缘抖动
    if (rp > 0) {
      var reach = 1 - rp;
      for (var py = H - 1; py >= horizon; py--) {
        var kk = (py - horizon) / (H - horizon);
        if (kk < reach - 0.02) continue;
        var hw = 5 + kk * 66;
        var half = Math.round(hw);
        for (var px = 160 - half; px <= 160 + half; px++) {
          var e = Math.abs(px - 160) / hw;
          var glow = (1 - e) * (0.35 + 0.65 * kk);
          var wave = 0.08 * Math.sin(py * 0.35 - t * 5);
          put(px, py, ditherRamp(road, glow * 3 + wave, px, py));
        }
        for (var d2 = 1; d2 <= 10; d2++) {
          var a = 0.22 * (1 - d2 / 11) * (0.4 + 0.6 * kk);
          addLightC(160 - half - d2, py, PAL.light[1], a);
          addLightC(160 + half + d2, py, PAL.light[1], a);
        }
      }
    }

    var step = Math.floor(t * 12) % 4;
    var walk = clamp01(lt / 6);
    var fy = Math.round(152 - walk * 24);
    K.figure(158, fy, { size: 'S', pose: 'walk', step: step, bob: step % 2, look: 1, rim: PAL.light[0] });
  }

  /* ------------------------------------------------------------------ 黎明 */

  function dawn(t, lt, shot) {
    var k = clamp01(lt / P(shot, 'dur', 20));
    var pan = Math.round(L.beatPos(t) * P(shot, 'pan', 1));

    K.skyBandSheared(PAL.dusk, 0, 134, 0.2, 6.0, 1.15, 0.12);
    rect(0, 134, W, H - 134, PAL.dusk[6]); // 远山压不到的地方要自己铺满，否则会漏出上一帧的像素
    K.starfield(t, { maxY: 70, gain: 0.8 * (1 - k), ox: pan });
    K.bigStar(238, 34, t, { bright: Math.max(0.15, 1 - k * 0.9), ray: 9, halo: 30, pulse: L.pulse(t, 2) });

    var drift = Math.round(lt * 2);
    K.cloud(64 + drift, 44, 26, PAL.dusk[2], PAL.dusk[3]);
    K.cloud(246 + drift, 62, 20, PAL.dusk[2], PAL.dusk[3]);
    K.cloud(150 + drift, 26, 16, PAL.dusk[1], PAL.dusk[2]);

    var sy = Math.round(136 - k * 26);
    disc(160, sy, 13, PAL.light[1]);
    disc(160, sy, 9, PAL.light[0]);
    addLightDisc(160, sy, 46, PAL.light[1], 0.4);
    for (var i = 0; i < 12; i++) {
      var ang = (i / 12) * Math.PI * 2 + 0.26;
      var len = 26 + 14 * L.pulse(t, 2);
      for (var r = 15; r < len; r++) {
        addLightC(
          Math.round(160 + Math.cos(ang) * r),
          Math.round(sy + Math.sin(ang) * r),
          PAL.light[1],
          0.28 * (1 - (r - 15) / (len - 15))
        );
      }
    }

    var FAR = { base: 132, amp: 11, freq: 0.021, phase: 0.6 };
    var NEAR = { base: 146, amp: 8, freq: 0.017, phase: 2.4 };
    var FORE = { base: 164, amp: 5, freq: 0.013, phase: 4.1 };
    K.drawRidge(FAR, pan, PAL.ground[3]);
    K.drawRidge(NEAR, pan * 2, PAL.ground[2]);
    var ax = 206;
    K.figure(ax, K.ridgeTop(ax, NEAR, pan * 2) + 1, {
      size: 'S',
      adult: true,
      look: 1,
      rim: PAL.light[1]
    });
    K.drawRidge(FORE, pan * 3, PAL.ground[1]);
    for (var g = 0; g < 90; g++) {
      var gx = Math.floor(hash2(g, 1, 77) * W);
      var gh = 1 + Math.floor(hash2(g, 2, 78) * 2);
      var top = K.ridgeTop(gx, FORE, pan * 3);
      for (var q = 0; q < gh; q++) put(gx, top - 1 - q, PAL.ground[0]);
    }
    for (var b = 0; b < 3; b++) {
      var bx = Math.round(60 + b * 22 + lt * 6);
      var by = 52 + b * 9 + Math.round(Math.sin(t * 2 + b) * 2);
      put(bx, by, PAL.ground[0]);
      put(bx - 1, by - 1, PAL.ground[0]);
      put(bx + 1, by - 1, PAL.ground[0]);
    }

    // 太阳在远山后面：光晕和光芒不能漏到山脊上
    for (var x = 0; x < W; x++) {
      for (var y = K.ridgeTop(x, FAR, pan); y < H; y++) L.cutLight(x, y);
    }
  }

  /* ------------------------------------------------------------------ 片尾 */

  function endcard(t, lt, shot) {
    var o = -6; // 黑板整体上移，歌词回到全片统一的 y=158（不越 5% 安全区）
    boardBase('dusk', o);
    var chalk = PAL.light[0];
    var glow = P(shot, 'glow', 1);

    K.chalkStar(160, 56 + o, 20, chalk, 1);
    K.smallStar(118, 40 + o, chalk, chalk);
    K.smallStar(204, 34 + o, chalk, chalk);
    K.smallStar(132, 80 + o, chalk, chalk);
    K.smallStar(196, 84 + o, chalk, chalk);

    var tw = 0.75 + 0.25 * Math.sin(t * 3.1);
    addLightDisc(160, 56 + o, 34, PAL.light[1], 0.45 * glow * tw);
    addLightDisc(160, 56 + o, 14, PAL.light[0], 0.5 * glow);

    L.drawTextCentered('逃跑计划 · 像素 MV', 108 + o, chalk, null);
    L.drawTextCentered('code-to-mv', 126 + o, PAL.light[1], null);
    K.dust(t, { gain: 0.7, c: chalk });
  }

  window.MVShots = {
    blackboard: blackboard,
    classroom: classroom,
    window: windowShot,
    rooftop: rooftop,
    marble: marbleShot,
    fieldrun: fieldrun,
    lost: lost,
    lightpath: lightpath,
    dawn: dawn,
    endcard: endcard
  };
})();
