# scene spec · rooftop

```
shot: verse1-02 / verse1-03 / verse2-01 / verse2-03 / final-03
time: 31.680–42.780 · 42.780–51.680 · 89.420–102.780 · 116.120–131.700 · 213.900–222.820
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 sky | 竖向抖动夜空 | sky | none | — |
| L1 stars | 星野 + 大星（240,32） | light | 闪烁 + 2 拍脉冲 | 24 |
| L2 city far | 远层城市剪影 + 窗灯 | night[2] + accent[1] | pan×2 | 24 |
| L3 city near | 近层城市剪影 + 窗灯 | night[1] + light[1] | pan×4 | 24 |
| L4 parapet | 女儿墙 + 顶沿高光 + 地面抖动 | night[0..3] + light[3] | 地面竖线 pan×6 | 24 |
| L5 props | 水箱 / 天线 | night[1..3] | none | — |
| L6 subject | 孩子 / 光做的朋友 / 大人 / 两人 | sprites | 12fps 起伏 1px | 12 |
| L7 light | 星屑（朋友淡出时） | light[0]（加色） | 固定种子 | 24 |
| L8 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：天空、地面 Bayer8；ghost 朋友用 Bayer8 做淡出。

## 2. render(t)

```js
function rooftop(t, lt, shot) {
  var pan = Math.round(L.beatPos(t) * P(shot,'pan',2));
  var who = P(shot,'who','kid'), bright = P(shot,'bright',1);
  skyBand(sky, 0, 126, 0.2, 5.2, 1.3);
  starfield(t, { maxY: 112, gain: 1.0, ox: pan });
  bigStar(240, 32, t, { bright: bright, ray: 11, halo: 34, pulse: L.pulse(t,2) });
  cityline(0, W, 126, 7,  night2, accent1, pan*2);
  cityline(0, W, 126, 19, night1, light1,  pan*4);
  女儿墙 rect(0,126,W,9,night3) + hline(0,125,W,light3) + 地面 ditherRamp(night, 1.7-(y-136)/44*1.2)
  水箱 + 天线
  var step = Math.floor(t * 12) % 4, F = 152, bob = step % 2;
  if (who==='kid')    figure(146, F, { size:'L', bob: bob, rim: light3 });
  if (who==='friend') { figure(146, F, {...});                      // 孩子
                        if (fade < 1) figure(100, F, { tint: light3, ghost: fade, rim: light0, bob: (step+2)%2 });
                        for (i<40) if (hash2(i,3,303) < fade) addLightC(px, py, light0, 0.55); }
  if (who==='adult')  figure(146, F, { size:'L', adult:true, bob: bob, rim: light3 });
  if (who==='both')   { figure(132, F, {...}); figure(182, F, { adult:true, bob:(step+2)%2 }); }
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| verse1-02 | 0.000 | cut in：屋顶，孩子（pan 2 px/beat） |
| verse1-03 | 0.000 | cut：多一个光做的朋友，friendFade 0.6（60% 像素已抖动掉） |
| verse2-01 | 0.000 | cut：朋友几乎散尽（friendFade 0.25） |
| verse2-03 | 0.000 | cut：站在屋顶的是长大的他 |
| final-03 | 0.000 | cut：孩子与大人并肩（132 / 182） |
| final-03 | 8.920 | cut → outro-01 |

## 4. Acceptance checks

- [x] 25% 可读（天空 / 城市 / 女儿墙 / 人物）
- [x] off-palette = 0（base 19 色）
- [x] 整数坐标；人物 12fps；脚底固定 152，起伏时腿补一行不腾空
- [x] 人物在暗背景上靠 1px 描边 + 受光边读出
- [x] 歌词 y=158，人物脚底 152，不重叠

## 5. Cost

8.9 ms/帧；五镜共 62.4 s = 1498 帧，约 14 s 纯渲染。
