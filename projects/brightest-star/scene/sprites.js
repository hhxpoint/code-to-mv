/* sprites.js — 人物精灵（全部 1px 手绘，不缩放）。
 *
 * 之前的 figure 是 rect 拼的纯色剪影，缩放后是 2x/3x 的大色块（mixel），和场景的
 * 1px 细节不在一个精度上。现在按实际尺寸画：孩子 39px/26px、大人 43px/30px、
 * 背影 33px/16px，颜色全部取自 starlit-32：
 *   头发 night[2]/night[3] · 皮肤 dusk[4]/dusk[3] · 围巾 accent[0]/accent[1]
 *   外套 sky[5]/sky[6]/sky[4] · 裤子 sky[2]/sky[3] · 鞋 night[0]
 * 画的时候自动描 1px 轮廓（night[0]），受光一侧的轮廓换成 rim 色——
 * 这样人物在深色夜空和亮色光路上都读得出来。
 *
 * 姿态：stand / walk(4 帧，12fps) / reach（举起的手臂叠加在身体上）。
 * 所有像素都是整数坐标；frame = f(t) 由调用方保证。
 */
(function () {
  'use strict';

  var L = window.MVLib;
  var PAL = L.PAL;
  var put = L.put;
  var bayer = L.bayer;

  var MAP = null;
  function cmap() {
    if (MAP) return MAP;
    MAP = {
      h: PAL.night[2], // 头发
      H: PAL.night[3], // 发丝高光
      s: PAL.dusk[4], // 皮肤
      S: PAL.dusk[3], // 脸颊/阴影
      e: PAL.night[0], // 眼睛
      r: PAL.accent[0], // 围巾
      R: PAL.accent[1], // 围巾高光
      j: PAL.sky[5], // 外套
      J: PAL.sky[6], // 外套受光
      k: PAL.sky[4], // 外套背光 / 袖子
      p: PAL.sky[2], // 裤子
      P: PAL.sky[3], // 裤子受光
      b: PAL.night[0] // 鞋
    };
    return MAP;
  }

  /* ------------------------------------------------------------------ 字符网格 */

  function grid(w, h) {
    var g = [];
    for (var y = 0; y < h; y++) {
      var row = [];
      for (var x = 0; x < w; x++) row.push('.');
      g.push(row);
    }
    return g;
  }

  function blit(g, rows, x, y) {
    for (var r = 0; r < rows.length; r++) {
      var gy = y + r;
      if (gy < 0 || gy >= g.length) continue;
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row.charAt(c);
        if (ch === '.' || ch === ' ') continue;
        var gx = x + c;
        if (gx < 0 || gx >= g[0].length) continue;
        g[gy][gx] = ch;
      }
    }
  }

  /* ------------------------------------------------------------------ 画 */

  function paint(g, x, y, o) {
    var map = cmap();
    var h = g.length;
    var w = g[0].length;
    var flip = o.look === -1;
    var tint = o.tint || null;
    var ghost = o.ghost || 0;
    var outline = o.outline === false ? null : o.outline || PAL.night[0];
    var r, c, ch, px;

    function at(rr, cc) {
      return g[rr][cc] !== '.';
    }
    function sx(cc) {
      return x + (flip ? w - 1 - cc : cc);
    }
    function skip(px2, py2) {
      return ghost > 0 && bayer(px2, py2) < ghost;
    }

    // 1) 轮廓：4 邻域，只在精灵包围盒内，所以脚底不会被描边
    if (outline) {
      for (r = 0; r < h; r++) {
        for (c = 0; c < w; c++) {
          if (at(r, c)) continue;
          if (
            (c > 0 && at(r, c - 1)) ||
            (c < w - 1 && at(r, c + 1)) ||
            (r > 0 && at(r - 1, c)) ||
            (r < h - 1 && at(r + 1, c))
          ) {
            px = sx(c);
            if (skip(px, y + r)) continue;
            put(px, y + r, tint || outline);
          }
        }
      }
    }

    // 2) 身体
    for (r = 0; r < h; r++) {
      for (c = 0; c < w; c++) {
        ch = g[r][c];
        if (ch === '.') continue;
        px = sx(c);
        if (skip(px, y + r)) continue;
        put(px, y + r, tint || map[ch] || PAL.night[0]);
      }
    }

    // 3) 受光边：每行最外侧的轮廓像素换成 rim 色（脸和眼睛不描，避免脸上多一道白边）。
    //    头发和腿用暗一档的 rim：整条亮边从头到脚会读成一根竖着的白棍子。
    if (o.rim) {
      var dir = o.rimDir === undefined ? 1 : o.rimDir;
      var rimHair = o.rimHair || PAL.sky[5];
      var rimLeg = o.rimLeg || PAL.sky[4];
      for (r = 0; r < h; r++) {
        var edge = -1;
        if (dir > 0) {
          for (c = w - 1; c >= 0; c--) {
            if (at(r, c)) {
              edge = c;
              break;
            }
          }
        } else {
          for (c = 0; c < w; c++) {
            if (at(r, c)) {
              edge = c;
              break;
            }
          }
        }
        if (edge < 0) continue;
        var ec = g[r][edge];
        if (ec === 's' || ec === 'S' || ec === 'e') continue;
        var col = o.rim;
        if (!tint) {
          if (ec === 'h' || ec === 'H') col = rimHair;
          else if (ec === 'p' || ec === 'P' || ec === 'b') col = rimLeg;
        }
        var e = edge + dir;
        if (e < 0 || e >= w) continue;
        px = sx(e);
        if (skip(px, y + r)) continue;
        put(px, y + r, col);
      }
    }
  }

  /* ------------------------------------------------------------------ 部件 */

  /* 孩子 · 大（15 宽，39 高）——屋顶近景 */
  var KID_L = {
    head: [
      '.....hhhhhh....',
      '...hhhhhhhhhh..',
      '..hhhHHhhhhhhh.',
      '..hhHHhhhhhhhh.',
      '.hhhhhhhhhhhhh.',
      '.hhhhhhssssss..',
      '.hhhhhssssssss.',
      '.hhhhsssessses.',
      '..hhhsssssssSs.',
      '...hsssssssss..',
      '.....ssssss....'
    ],
    scarf: ['....rrrrrrrrr..', '..rrrrrRRrrrr..', '.rr...rrrrrr...'],
    torso: [
      '....jjjjjjjj...',
      '...kjJjjjjjjj..',
      '...kjJjjjjjjj..',
      '...kjJjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...sjjjjjjjjs..',
      '....jjjjjjjj...',
      '....kkkkkkkk...'
    ],
    legs: [
      '....pppppppp...',
      '....ppp.ppp....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppp.ppp....',
      '....bbb.bbbb...',
      '....bbb.bbbb...'
    ]
  };

  /* 大人 · 大（15 宽，43 高）——同一个孩子长大：同样的头发和围巾，更长的外套和腿 */
  var ADULT_L = {
    head: [
      '......hhhh.....',
      '.....hhhhhh....',
      '...hhhhhhhhhh..',
      '..hhhHHhhhhhhh.',
      '..hhHHhhhhhhhh.',
      '.hhhhhhhhhhhhh.',
      '.hhhhhhssssss..',
      '.hhhhhssssssss.',
      '.hhhhsssessses.',
      '..hhhsssssssSs.',
      '...hsssssssss..',
      '.....ssssss....'
    ],
    scarf: ['....rrrrrrrrr..', '..rrrrrRRrrrr..', '.rr...rrrrrr...'],
    torso: [
      '....jjjjjjjj...',
      '...kjJjjjjjjj..',
      '...kjJjjjjjjj..',
      '...kjJjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...sjjjjjjjjs..',
      '....jjjjjjjj...',
      '....kkkkkkkk...'
    ],
    legs: [
      '....pppppppp...',
      '....ppp.ppp....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppp.ppp....',
      '....bbb.bbbb...',
      '....bbb.bbbb...'
    ]
  };

  /* 孩子 · 小（11 宽，26 高）——田野 / 迷路 / 光路 */
  var KID_S = {
    head: [
      '...hhhh....',
      '..hhhhhhh..',
      '.hhHHhhhhh.',
      '.hhhhhhhhh.',
      '.hhhssssss.',
      '.hhssesses.',
      '..hssssss..',
      '...sssss...'
    ],
    scarf: ['..rrrrrrr..', '.rrrrRRrrr.'],
    torso: [
      '..jjjjjjj..',
      '.kjjjjjJjj.',
      '.kjjjjjJjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjk.',
      '..jjjjjjj..',
      '..kkkkkkk..'
    ],
    legs: [
      '..ppppppp..',
      '...pp.pp...',
      '...pP.pP...',
      '...pP.pP...',
      '...pP.pP...',
      '...pp.pp...',
      '...bb.bbb..',
      '...bb.bbb..'
    ],
    walk: [
      [
        '.ppppppppp.',
        '.pp.....pp.',
        '.pP.....pP.',
        '.pp.....pp.',
        '.pp.....pp.',
        '.pp.....pp.',
        '.bb.....bbb',
        '.bb.....bbb'
      ],
      [
        '..ppppppp..',
        '...ppppp...',
        '...ppppp...',
        '...ppppp...',
        '...ppppp...',
        '...ppppp...',
        '...bb.bbb..',
        '......bbb..'
      ],
      [
        '..ppppppp..',
        '..pp...pp..',
        '.pp.....pp.',
        '.pP.....pP.',
        '.pp.....pp.',
        '.pp.....pp.',
        '.bb.....bb.',
        '.bb.....bbb'
      ],
      [
        '..ppppppp..',
        '...ppppp...',
        '...ppppp...',
        '...ppppp...',
        '...ppppp...',
        '...ppppp...',
        '...bb.bbb..',
        '...bb......'
      ]
    ]
  };

  /* 大人 · 小（11 宽，30 高）——教室夜戏 / 黎明 */
  var ADULT_S = {
    head: KID_S.head,
    scarf: KID_S.scarf,
    torso: [
      '..jjjjjjj..',
      '.kjjjjjJjj.',
      '.kjjjjjJjj.',
      '.kjjjjjJjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjk.',
      '.sjjjjjjjs.',
      '..kkkkkkk..'
    ],
    legs: [
      '..ppppppp..',
      '...pp.pp...',
      '...pP.pP...',
      '...pP.pP...',
      '...pP.pP...',
      '...pP.pP...',
      '...pP.pP...',
      '...pp.pp...',
      '...bb.bbb..',
      '...bb.bbb..'
    ]
  };

  /* 背影 · 大（15 宽，33 高）——窗前 */
  var BACK_L = {
    head: [
      '.....hhhhhh....',
      '...hhhHHhhhhh..',
      '..hhhHHHhhhhhh.',
      '..hhHHhhhhhhhh.',
      '.hhhhhhhhhhhhh.',
      '.hhhhhhhhhhhhh.',
      '.shhHhhhhhhhhs.',
      '.hhhhhhhhhhhhh.',
      '..hhhhhhhhhhh..',
      '...hhhhhhhhh...',
      '.....hhhhhh....'
    ],
    scarf: ['....rrrrrrrrr..', '..rrrrrRRrrrr..'],
    torso: [
      '....jjjjjjjj...',
      '...kjJjjjjjjj..',
      '...kjJjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...kjjjjjjjjj..',
      '...sjjjjjjjjs..',
      '....jjjjjjjj...',
      '....kkkkkkkk...'
    ],
    legs: [
      '....pppppppp...',
      '....ppp.ppp....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....ppP.ppP....',
      '....bbb.bbb....',
      '....bbb.bbb....'
    ]
  };

  /* 背影 · 小（11 宽，16 高）——坐在课桌前，下半身被课桌挡住 */
  var BACK_S = {
    head: [
      '...hhhh....',
      '..hHHhhh...',
      '.hhHhhhhhh.',
      '.hhhHhhhhh.',
      '.hhhhhhhhh.',
      '.hhhhhhhhh.',
      '..hhhhhhh..',
      '...hhhhh...'
    ],
    scarf: ['..rrrrrrr..', '.rrrrRRrrr.'],
    torso: [
      '..jjjjjjj..',
      '.kjjjjjJjj.',
      '.kjjjjjJjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjj.',
      '.kjjjjjjjk.'
    ]
  };

  /* 举起的手臂（reach）：从肩部斜向上伸向那颗星。
   * 画在头部右侧外面（不压在脸上），手在头顶高度。 */
  var ARM_REACH = ['....ss', '...jj.', '...jj.', '..jj..', '..jj..', '..jj..', '.jj...', '.jj...', 'jj....', 'jj....'];

  /* ------------------------------------------------------------------ 组合 */

  function checkRows(name, rows, w) {
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].length !== w) {
        throw new Error('sprite ' + name + ' row ' + i + ' is ' + rows[i].length + ' wide, expected ' + w);
      }
    }
  }

  (function validate() {
    var sets = { KID_L: KID_L, ADULT_L: ADULT_L, KID_S: KID_S, ADULT_S: ADULT_S, BACK_L: BACK_L, BACK_S: BACK_S };
    Object.keys(sets).forEach(function (name) {
      var s = sets[name];
      var w = s.head[0].length;
      ['head', 'scarf', 'torso', 'legs'].forEach(function (part) {
        if (s[part]) checkRows(name + '.' + part, s[part], w);
      });
      if (s.walk) {
        s.walk.forEach(function (legs, i) {
          checkRows(name + '.walk' + i, legs, w);
        });
      }
    });
  })();

  /* 把 head/scarf/torso/legs 竖着拼起来；bob=1 时上半身抬高 1px，腿补一行保持脚不离地 */
  function assemble(parts, w, ox, bob, extra) {
    var upper = parts.head.length + parts.scarf.length + parts.torso.length;
    var legs = parts.legs;
    var h = 1 + upper + legs.length;
    var g = grid(w, h);
    var y = 1 - bob;
    blit(g, parts.head, ox, y);
    y += parts.head.length;
    blit(g, parts.scarf, ox, y);
    y += parts.scarf.length;
    blit(g, parts.torso, ox, y);
    if (extra) extra(g, ox, y);
    var legY = h - legs.length;
    blit(g, legs, ox, legY);
    if (bob) blit(g, [legs[0]], ox, legY - 1);
    return { g: g, ox: ox, feet: h };
  }

  /* ------------------------------------------------------------------ 对外 */

  /* 侧面人物：x 为精灵盒左沿，feetY 为脚底（不含描边）。
   * o.size 'L'|'S' · o.adult · o.pose stand|walk|reach · o.step 0..3
   * o.look 1|-1 · o.bob 0|1 · o.rim / o.rimDir · o.ghost 0..1 · o.tint */
  function figure(x, feetY, o) {
    o = o || {};
    var small = o.size === 'S';
    var parts = o.adult ? (small ? ADULT_S : ADULT_L) : small ? KID_S : KID_L;
    var legs = parts.legs;
    if (o.pose === 'walk' && parts.walk) {
      legs = parts.walk[((o.step || 0) % 4 + 4) % 4];
    }
    var w = 15;
    var ox = small ? 2 : 0;
    var extra = null;
    if (o.pose === 'reach' && small && !o.adult) {
      // 手臂要伸到头部右边，网格加宽三格留给手臂和描边
      w = 18;
      extra = function (g, gx, gy) {
        blit(g, ARM_REACH, gx + 9, gy - 8);
      };
    }
    var b = assemble({ head: parts.head, scarf: parts.scarf, torso: parts.torso, legs: legs }, w, ox, o.bob ? 1 : 0, extra);
    paint(b.g, x - b.ox, feetY - b.feet, o);
  }

  /* 背影：x 为左沿，topY 为头顶 */
  function backFigure(x, topY, o) {
    o = o || {};
    var parts = o.size === 'S' ? BACK_S : BACK_L;
    var w = parts.head[0].length;
    var g = grid(w, parts.head.length + parts.scarf.length + parts.torso.length + (parts.legs ? parts.legs.length : 0));
    var y = 0;
    blit(g, parts.head, 0, y);
    y += parts.head.length;
    blit(g, parts.scarf, 0, y);
    y += parts.scarf.length;
    blit(g, parts.torso, 0, y);
    y += parts.torso.length;
    if (parts.legs) blit(g, parts.legs, 0, y);
    paint(g, x, topY, o);
  }

  window.MVSprites = {
    figure: figure,
    backFigure: backFigure,
    heights: { kidL: 39, kidS: 26, adultL: 43, adultS: 30, backL: 33, backS: 16 }
  };
})();
