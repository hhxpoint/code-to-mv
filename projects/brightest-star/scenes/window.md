# scene spec · window

```
shot: verse1-01（黄昏窗边）/ verse2-02（夜窗）
time: 18.320 – 31.680（13.36 s）· 102.780 – 116.120（13.34 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 wall | 室内墙 + 顶线 | ground[1..2]（夜：night[1..2]） | none | — |
| L1 sky | 窗外竖向抖动天空 | dusk（夜：sky） | none | — |
| L2 far | 远山剪影 + 树线 | ground[2] / ground[1]（夜：night[1..0]） | none | — |
| L3 stars | 34 颗闪烁星 + 大星（starAt 后淡入） | light | 0.5±0.5 sin 闪烁 | 24 |
| L4 frame | 窗框 / 窗台 / 窗帘 | room[3]（夜：night[3]）/ dusk[2..3] | none | — |
| L5 subject | 孩子的背影（15×33） | sprites | none（站定） | — |
| L6 light | 窗口光晕 + sunbeam + 浮尘 | light[0..3]（加色） | 固定步长 | 24 |
| L7 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：天空 Bayer8；光束 Bayer8；无渐变。

## 2. render(t)

```js
function windowShot(t, lt, shot) {
  var night = P(shot,'mode','dusk') === 'night';
  var starAt = P(shot,'starAt',0), sg = P(shot,'starGain',1);
  rect(0,0,W,H, night ? night2 : ground2); hline(0,0,W, night ? night1 : ground1);
  rect(x0-4, y0-4, ..., frame);                      // 窗框 92..228 × 14..116
  skyRect(night ? sky : dusk, x0, x1, y0, y1, ...);
  远山 + 树线（hash2(x,5,71) 固定）
  for (i<34) addLight(sx, sy, v*0.6, v*0.66, v*0.9)  // 闪烁
  var sp = clamp01((lt - starAt) / 1.2);
  if (sp > 0) bigStar(196, 40, t, { bright: sp, ray: 9, halo: 26, pulse: L.pulse(t,2) });
  窗棂 + 窗台 + 窗帘褶
  backFigure(150, 118, { size:'L', rim: light1 });   // 背影，头顶 118，脚底 150
  addLightDisc(160, 70, 90, night ? light3 : light1, night ? 0.12 : 0.16);
  sunbeam(196, 40, 150, 178, 22, night ? light3 : light1, night ? 0.3 : 0.42, 0.8);
  dust(t, { gain: 0.6 });
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| verse1-01 | 0.000 | cut in：黄昏窗边，孩子背影 |
| verse1-01 | 2.200 | 大星开始淡入（1.2s） |
| verse1-01 | 13.360 | cut → verse1-02 |
| verse2-02 | 0.000 | cut in：夜窗，星星更亮（starGain 1.4） |
| verse2-02 | 0.500 | 大星淡入 |
| verse2-02 | 13.340 | cut → verse2-03 |

## 4. Acceptance checks

- [x] 25% 可读（窗 / 远山 / 背影三层）
- [x] off-palette = 0（base 18–24 色）
- [x] 整数坐标；无跨帧状态
- [x] 背影在窗台前，不压窗框（x 150–164）
- [x] 歌词 y=158，背影脚底 150，不重叠

## 5. Cost

12.6 ms/帧；两镜共 26.7 s = 641 帧，约 8 s 纯渲染。
