# scene spec · lost

```
shot: chorus1-01 / chorus2-01 / final-01
time: 71.680–80.600（8.92 s）· 153.920–162.800（8.88 s）· 185.020–198.360（13.34 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 sky | 最暗的夜空 | sky[0] | none | — |
| L1 canopy | 树冠剪影，在 x=240±24 留缺口 | night[0] | none | — |
| L2 trees | 三层树干（sky[1] / night[2] / night[0]），带枝杈 | sky / night | pan×(1..3)/2 | 24 |
| L3 star | 缺口里漏下来的星（bright 0.25+0.5·glow） | light[0..2] | 2 拍脉冲 | 24 |
| L4 glow | 星的两团微光 | light[3] / light[0]（加色） | 固定 | 24 |
| L5 fog | 地面雾（y≥140，Bayer 阈值随 y 升高） | sky[1] | none | — |
| L6 fireflies | 10 只萤火 | light[1]（加色） | sin 漂移 + 闪烁 | 24 |
| L7 subject | 孩子（11×26）走在雾里 | sprites | 12fps 走路 4 帧 | 12 |
| L8 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：雾 Bayer8；无渐变。

## 2. render(t)

```js
function lost(t, lt, shot) {
  var pan = Math.round(L.beatPos(t) * P(shot,'pan',4));
  var gl = P(shot,'glow',0.35);
  clearColor(sky0);
  树冠: h = 20 + round(8*sin(x*0.05+1) + 5*sin(x*0.13)); if (|x-240|<24) h = min(h, 6)
  for (l<3) 树干层: off = (pan*(l+1)/2) % gap; 位置 jitter hash2(idx,l,seed)
  雾: for (y>=140) f = (y-140)/40*1.1; if (f > bayer(x,y)) put(x,y,sky1)
  addLightDisc(240,30,40, light3, 0.5*gl); addLightDisc(240,30,14, light0, 0.55*gl);
  bigStar(240, 26, t, { bright: 0.25 + 0.5*gl, ray: 6, halo: 0, pulse: L.pulse(t,2) });
  for (i<10) if (tw > 0.72) addLightC(fx + round(sin(t*0.7+i)*3), fy, light1, 0.5);
  var step = Math.floor(t * 12) % 4;
  figure(120, 152, { size:'S', pose:'walk', step: step, bob: step % 2, look: 1, rim: light0 });
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| chorus1-01 | 0.000 | cut in：树林，星被树冠挡住，只剩微光（glow 0.35） |
| chorus1-01 | 8.920 | cut → chorus1-02（光路） |
| chorus2-01 | 0.000 | cut in：更亮一点（glow 0.5） |
| chorus2-01 | 8.880 | cut → chorus2-02 |
| final-01 | 0.000 | cut in：最亮（glow 0.7），pan 6 |
| final-01 | 13.340 | cut → final-02 |

## 4. Acceptance checks

- [x] 25% 可读（暗，但树层 + 缺口 + 人物可辨）
- [x] off-palette = 0（base 15–16 色）
- [x] 整数坐标；人物 12fps
- [x] 人物靠 1px 描边 + 受光边在暗场里读出
- [x] 歌词 y=158，人物脚底 152，不重叠

## 5. Cost

7.4 ms/帧；三镜共 31.14 s = 747 帧，约 6 s 纯渲染。
