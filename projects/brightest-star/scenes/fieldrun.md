# scene spec · fieldrun

```
shot: pre1-02 / pre2-02
time: 62.800 – 71.680（8.88 s）· 145.040 – 153.920（8.88 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 sky | 黄昏竖向抖动（sky→dusk 混合） | sky[1..3] / dusk | none | — |
| L1 stars | 星野（maxY 56）+ 大星（252,28） | light | 闪烁 + 2 拍脉冲 | 24 |
| L2 far | 远山 | dusk[2] | pan>>2 | 24 |
| L3 near | 近山（孩子站在这条山脊上） | ground[3] | pan>>1 | 24 |
| L4 subject | 孩子（11×26），举手伸向星 | sprites | 12fps 走路 4 帧 / reach 姿势 | 12 |
| L5 fore | 前景山脊 + 草 + 野花 | ground[2] / ground[1] / accent | pan | 24 |
| L6 dust | 扬起的草屑 | ground[2] | 固定种子 + step | 24 |
| L7 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：天空 Bayer8；无渐变。

## 2. render(t)

```js
function fieldrun(t, lt, shot) {
  var pan = Math.round(L.beatPos(t) * P(shot,'pan',8));
  var reach = P(shot,'reach',0);
  skyBand(mixRamp([sky1, sky2, sky3], dusk), 0, 124, 0, 9.2, 1.15);
  starfield(t, { maxY: 56, gain: 0.9, ox: pan >> 2 });
  bigStar(252, 28, t, { bright: 1, ray: 12, halo: 36, pulse: L.pulse(t,2) });
  drawRidge(FAR,  pan >> 2, dusk2);
  drawRidge(NEAR, pan >> 1, ground3);
  var step = Math.floor(t * 12) % 4, kx = 96;
  var feet = ridgeTop(kx, NEAR, pan >> 1) + 1;
  figure(kx, feet, { size:'S', pose: reach > 0.5 ? 'reach' : 'walk', step: step, bob: step % 2, look: 1, rim: light1 });
  drawRidge(FORE, pan, ground2);
  草 60 株 + 野花 26 朵（hash2 固定）+ 草屑 8 粒
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| pre1-02 | 0.000 | cut in：田野，孩子奔跑（pan 8 px/beat） |
| pre1-02 | 0–8.880 | `reach: 1` → 手臂举向右上方的星（网格加宽到 18，手在头顶高度） |
| pre1-02 | 8.880 | cut → chorus1-01 |
| pre2-02 | 0.000 | cut in：同一条路，pan 10 px/beat（更快） |
| pre2-02 | 8.880 | cut → chorus2-01 |

## 4. Acceptance checks

- [x] 25% 可读（天空 / 远山 / 人物 / 前景四层）
- [x] off-palette = 0（base 24 色）
- [x] 整数坐标；人物 12fps；脚底贴合山脊（`ridgeTop + 1`）
- [x] 手臂在头部右侧之外，不压脸
- [x] 歌词 y=158，人物脚底 ≈131，不重叠

## 5. Cost

10.3 ms/帧；两镜共 17.76 s = 426 帧，约 5 s 纯渲染。
