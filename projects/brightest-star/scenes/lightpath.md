# scene spec · lightpath（副歌主镜头 / 记忆点）

```
shot: chorus1-02 / chorus2-02 / final-02
time: 80.600–89.420（8.82 s）· 162.800–169.460（6.66 s）· 198.360–213.900（15.54 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 sky | 夜空竖向抖动（horizon 112） | sky | none | — |
| L1 stars | 星野（maxY 106） | light | 闪烁 | 24 |
| L2 bigstar | 大星（160,30），ray 10→24，halo 30→52 | light | burst 0.6s + 2 拍脉冲 | 24 |
| L3 burst | 星屑 26 粒（固定种子，寿命循环） | light[0]（加色） | t·0.6 循环 | 24 |
| L4 ground | 两侧压暗的地面 | night | none | — |
| L5 road | 光路：自下而上铺开，透视收窄，边缘抖动 + 两侧加色光 | night[2] → light[2] → light[1] → light[0] | reveal 2.2s + 波动 | 24 |
| L6 subject | 孩子沿光路往上走（y 152 → 128） | sprites | 12fps 走路 4 帧 | 12 |
| L7 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：天空、地面、光路全部 Bayer8（`ditherRamp`）；光路边缘是抖动出来的，不是渐变。

## 2. render(t)

```js
function lightpath(t, lt, shot) {
  var reveal = P(shot,'revealAt',0);
  var rp = clamp01((lt - reveal) / 2.2);            // 光路铺开进度
  var burst = clamp01((lt - reveal) / 0.6);         // 星芒炸开
  var pulse = L.pulse(t, 2), horizon = 112;
  skyBand(sky, 0, horizon, 0.2, 5.8, 1.25);
  starfield(t, { maxY: horizon - 6, gain: 1.25 });
  bigStar(160, 30, t, { bright: 0.4 + 0.6*burst, ray: round(10 + 14*burst*(0.7+0.3*pulse)), halo: round(30 + 22*burst), pulse });
  for (i<26) addLightC(sx, sy, light0, 0.6*(1-life)*burst);
  地面: ditherRamp(night, max(0, 1.3 - k*0.8 - (d>1 ? 0.5 : 0)))
  if (rp > 0) for (py = H-1; py >= horizon; py--) {
    var kk = (py - horizon) / (H - horizon);
    if (kk < (1 - rp) - 0.02) continue;             // 还没铺到
    var hw = 5 + kk * 66, half = round(hw);
    for (px in 160±half) put(px, py, ditherRamp(road, glow*3 + wave, px, py));
    for (d2 = 1..10) addLightC(160 ± (half + d2), py, light1, a);   // 两侧辉光
  }
  var step = Math.floor(t * 12) % 4, walk = clamp01(lt / 6);
  figure(158, Math.round(152 - walk * 24), { size:'S', pose:'walk', step, bob: step % 2, look: 1, rim: light0 });
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| chorus1-02 | 0.000 | cut in：黑夜里只有星 |
| chorus1-02 | 0.400 | reveal 开始：星芒炸开（0.6s）+ 光路自下而上铺开（2.2s） |
| chorus1-02 | 2.600 | 光路铺满，孩子开始往上走（6s 走 24px） |
| chorus1-02 | 8.820 | cut → verse2-01 |
| chorus2-02 | 0.200 | reveal |
| chorus2-02 | 6.660 | cut → bridge-01 |
| final-02 | 0.200 | reveal（最长的一次，15.54s） |
| final-02 | 15.540 | cut → final-03 |

## 4. Acceptance checks

- [x] 25% 可读（光路是画面里唯一的亮形状）
- [x] off-palette = 0（base 17 色）
- [x] 整数坐标；人物 12fps；光路半宽 `Math.round`
- [x] 光路边缘是 Bayer 抖动，不是渐变
- [x] 歌词 y=158，人物从 y=152 往上走，不重叠

## 5. Cost

12.2 ms/帧；三镜共 31.02 s = 744 帧，约 9 s 纯渲染。
