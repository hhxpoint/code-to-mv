# scene spec · endcard

```
shot: outro-02
time: 240.540 – 252.331（11.79 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 wall | 竖向抖动墙色 | dusk[4..5] | none | — |
| L1 board | 木框 + 板面 + 粉笔槽 + 板擦（与 intro-01 同一块黑板） | room / ground | none | — |
| L2 chalk | 居中粉笔星（160,50，r=20）+ 4 颗小星 | light[0] | none | — |
| L3 light | 星的光晕 + 核心光 | light[0..1]（加色） | 0.75±0.25 sin 闪烁 | 24 |
| L4 credit | 「逃跑计划 · 像素 MV」/「code-to-mv」 | light[0] / light[1] | none | — |
| L5 dust | 粉笔灰 | light[0] | 固定步长 | 24 |
| L6 text | 最后一行歌词，y=158（黑板整体上移 6px 让出粉笔槽） | sky[5] → light[0] | 逐字 | — |

抖动：墙色、光晕 Bayer8。

## 2. render(t)

```js
function endcard(t, lt, shot) {
  var o = -6;                                       // 黑板整体上移，给歌词让出 5% 安全区
  boardBase('dusk', o);                             // 与片头同一块黑板：首尾呼应
  var chalk = light0, glow = P(shot,'glow',1);
  chalkStar(160, 56 + o, 20, chalk, 1);
  smallStar(118,40+o,chalk,chalk); smallStar(204,34+o,...); smallStar(132,80+o,...); smallStar(196,84+o,...);
  var tw = 0.75 + 0.25 * Math.sin(t * 3.1);
  addLightDisc(160, 56 + o, 34, light1, 0.45 * glow * tw);
  addLightDisc(160, 56 + o, 14, light0, 0.5 * glow);
  drawTextCentered('逃跑计划 · 像素 MV', 108 + o, chalk, null);
  drawTextCentered('code-to-mv', 126 + o, light1, null);
  dust(t, { gain: 0.7, c: chalk });
}
```

## 3. Timing map

| lt (s) | event |
|---|---|
| 0.000 | cut in：黑板 + 粉笔星（片头那颗星的"长大版"） |
| 0.000 | 最后一行歌词（240.16–246.08）跨过切点继续显示，y=158 |
| 11.791 | 曲终 |

## 4. Acceptance checks

- [x] 25% 可读（黑板 / 星 / 署名）
- [x] off-palette = 0（base 14 色）
- [x] 整数坐标；无跨帧状态
- [x] 歌词在粉笔槽（151–155）下方，不压署名；底边 169 ≤ 安全线 171
- [x] 与 intro-01 同一块黑板（`boardBase` 复用，板面噪点按未平移的 y 取 hash）

## 5. Cost

11.8 ms/帧；11.79 s = 283 帧，约 4 s 纯渲染。
