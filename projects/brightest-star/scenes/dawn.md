# scene spec · dawn

```
shot: outro-01
time: 222.820 – 240.540（17.72 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 sky | 晨光竖向抖动（带 0.12 斜切） | dusk | none | — |
| L1 stars | 星野，亮度随 k 淡出 | light | 闪烁 + (1-k) 淡出 | 24 |
| L2 bigstar | 大星（238,34），bright 1 → 0.15 | light | 2 拍脉冲 | 24 |
| L3 clouds | 三朵云 | dusk[1..3] | lt·2 px 漂移 | 24 |
| L4 sun | 太阳圆盘（y 136 → 110）+ 光晕 + 12 道光芒 | light[0..1] | k 上升 + 2 拍脉冲 | 24 |
| L5 far | 远山 | ground[3] | pan | 24 |
| L6 near | 近山（大人站在这条山脊上） | ground[2] | pan×2 | 24 |
| L7 subject | 大人（11×30） | sprites | none（站定） | — |
| L8 fore | 前景山脊 + 草 | ground[0..1] | pan×3 | 24 |
| L9 birds | 三只鸟 | ground[0] | sin 上下 | 24 |
| L10 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：天空、光芒 Bayer8；无渐变。

## 2. render(t)

```js
function dawn(t, lt, shot) {
  var k = clamp01(lt / P(shot,'dur',20));
  var pan = Math.round(L.beatPos(t) * P(shot,'pan',1));
  skyBandSheared(dusk, 0, 134, 0.2, 6.0, 1.15, 0.12);
  rect(0, 134, W, H - 134, dusk6);              // 远山压不到的地方自己铺满（否则漏出上一帧）
  starfield(t, { maxY: 70, gain: 0.8 * (1 - k), ox: pan });
  bigStar(238, 34, t, { bright: Math.max(0.15, 1 - k*0.9), ray: 9, halo: 30, pulse: L.pulse(t,2) });
  var drift = Math.round(lt * 2);
  cloud(64+drift, 44, 26, dusk2, dusk3); cloud(246+drift, 62, 20, ...); cloud(150+drift, 26, 16, dusk1, dusk2);
  var sy = Math.round(136 - k * 26);
  disc(160, sy, 13, light1); disc(160, sy, 9, light0); addLightDisc(160, sy, 46, light1, 0.4);
  for (i<12) 光芒: r = 15..len, len = 26 + 14*pulse
  drawRidge(FAR, pan, ground3); drawRidge(NEAR, pan*2, ground2);
  var ax = 206;
  figure(ax, ridgeTop(ax, NEAR, pan*2) + 1, { size:'S', adult:true, look:1, rim: light1 });
  drawRidge(FORE, pan*3, ground1); 草 90 株
  for (b<3) 鸟
  for (x<W) for (y = ridgeTop(x, FAR, pan) .. H) cutLight(x, y);   // 太阳在山后，光晕不漏到山脊上
}
```

## 3. Timing map

| lt (s) | event |
|---|---|
| 0.000 | cut in：黎明前的山脊，大人站着 |
| 0 → 17.72 | k: 0 → 1：星淡出、太阳升起 26px、云漂移 |
| 17.720 | cut → outro-02（片尾黑板） |

## 4. Acceptance checks

- [x] 25% 可读（天空 / 太阳 / 山脊 / 人物）
- [x] off-palette = 0（base 25 色）
- [x] 整数坐标；脚底贴合山脊
- [x] 太阳光晕被远山挡住（cutLight），山脊不被加色洗白
- [x] 星随 k 淡出而不是突然消失
- [x] 歌词 y=158，人物脚底 ≈147，不重叠

## 5. Cost

9.9 ms/帧；17.72 s = 425 帧，约 4 s 纯渲染。
