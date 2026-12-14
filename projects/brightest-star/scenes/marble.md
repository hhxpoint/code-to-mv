# scene spec · marble

```
shot: pre1-01 / pre2-01
time: 51.680 – 62.800（11.12 s）· 131.700 – 145.040（13.34 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 desk | 桌面抖动 + 木纹横线（22 条，固定种子） | ground | none | — |
| L1 paper | 画纸 + 纸边高光 + 蜡笔画（地平线 / 小人 / 星） | light[0] / accent | none | — |
| L2 marble | 玻璃弹珠（r=22）+ 接触阴影（Bayer 0.6） | sky / light | 内部星旋 t·0.8 | 24 |
| L3 star | 弹珠里的大星（核心 light[0]） | light | 2 拍脉冲 | 24 |
| L4 caustic | 焦散光斑 ×2 | light[3] / light[0]（加色） | 0.5±0.2 脉冲 | 24 |
| L5 props | 三支蜡笔 / 铅笔 / 橡皮 | accent / sky[5] / light[0] | none | — |
| L6 light | sunbeam + 浮尘 | light[3] / light[0]（加色） | 固定步长 | 24 |
| L7 text | 歌词 | sky[5] → light[0] | 逐字 | — |

抖动：桌面 Bayer8；接触阴影 Bayer8（阈值 0.6）。

## 2. render(t)

```js
function marbleShot(t, lt, shot) {
  var pulse = L.pulse(t, 2);
  桌面: ditherRamp(ground, 3.3 - y/H*1.1) + 22 条木纹 hline
  画纸 rect(156,16,136,100) + 蜡笔画（chalkLine 地平线 / 小人 / chalkStar / smallStar×3）
  接触阴影: 椭圆 (r+9)×(√20) 内 bayer < 0.6 → ground[0]
  caustic(mx+30, my+16, 16, light3, 0.5 + 0.2*pulse); caustic(mx+24, my+12, 9, light0, 0.4);
  marble(mx, my, r, { swirl: t * 0.8 });
  bigStar(mx+2, my-1, t, { ray: 8, halo: 0, pulse: pulse, core: light0, near: light0, far: light1 });
  蜡笔 ×3 / 铅笔 / 橡皮
  sunbeam(300, 0, 120, 150, 22, light3, 0.22, 0.7);
  dust(t, { gain: 0.5 });
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| pre1-01 | 0.000 | cut in：课桌静物，弹珠里有一颗星 |
| pre1-01 | 11.120 | cut → pre1-02 |
| pre2-01 | 0.000 | cut in：同一张桌子，弹珠里的星更亮 |
| pre2-01 | 13.340 | cut → pre2-02 |

## 4. Acceptance checks

- [x] 25% 可读（桌面 / 画纸 / 弹珠三块）
- [x] off-palette = 0（base 14 色）
- [x] 整数坐标；无跨帧状态
- [x] 弹珠内的星与焦散同步脉动
- [x] 歌词 y=158，弹珠下沿 134，不重叠

## 5. Cost

13.9 ms/帧；两镜共 24.46 s = 587 帧，约 8 s 纯渲染。
