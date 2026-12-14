# scene spec · blackboard

```
shot: intro-01（片头黑板）
time: 0.000 – 9.420（9.42 s，≈16.8 拍）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 wall | 竖向抖动墙色 | dusk[4..5] | none | — |
| L1 board | 木框 + 板面 + 板面噪点（hash2 固定种子） | room[0..3] / ground[1..3] | none | — |
| L2 chalk | 标题粉笔字（2× 字距 11）、粉笔星、地平线、粉笔小人 | light[0] / accent | 逐笔写出 | 24 |
| L3 light | 粉笔星光晕 + 十字光条 | light[0..1]（加色） | 0.75±0.25 sin 闪烁 | 24 |
| L4 dust | 粉笔灰 | light[0] | 固定步长漂移 | 24 |
| L5 text | 无（`text: null`） | — | — | — |

抖动：全部 Bayer8（墙色、板面光晕）；板面噪点用 `hash2(x>>3, y>>1, 91)`，不随时间变。

## 2. render(t)

```js
function blackboard(t, lt, shot) {
  boardBase(P(shot,'mode','dusk'));                 // 墙 + 框 + 板面 + 粉笔槽 + 板擦
  var reveal = clamp01((lt - titleAt) / 3.4) * 7;   // 7 个字逐个写出
  if (title && reveal > 0) chalkText('夜空中最亮的星', 76, 20, light0, reveal, 11, 2, true);
  var sp = clamp01((lt - starAt) / 1.6);            // 粉笔星 1.6s 画完
  if (sp > 0) { chalkStar(252, 68, 15, light0, sp); if (sp >= 1) smallStar×3 }
  var dp = clamp01((lt - drawAt) / 2.4);            // 地平线 → 小人 → 小星
  if (dp > 0) { chalkLine(56,128, round(56+208*dp), 128); if (dp>0.45) chalkKid(148,127); if (fp>0.5) smallStar×4 }
  if (glow > 0) addLightDisc(252, 68, 30, light1, 0.5*glow*tw) + 十字光条 16px
  dust(t, { gain: 0.8, c: light0 });
}
```

约束：所有 `Math.round`；无 `Math.random()`；`titleAt/starAt/drawAt < 0` 表示该元素不出现（片尾复用同一函数）。

## 3. Timing map

| lt (s) | event | type |
|---|---|---|
| 0.000 | shot in（黑板空板） | cut |
| 0.500 | 标题开始逐字写出（3.4s 写完 7 字） | text in |
| 4.400 | 粉笔星开始画（1.6s） | motif in |
| 6.000 | 粉笔星完成 + 3 颗小星 | motif done |
| 5.600 | 地平线开始画（2.4s） | draw |
| 6.680 | 粉笔小人出现 | draw |
| 7.400 | 4 颗小星出现 | draw |
| 9.420 | cut → intro-02 | cut |

## 4. Acceptance checks

- [x] 25% 缩放下单帧可读（黑板 + 粉笔字 + 星）
- [x] off-palette = 0（base 12 色）
- [x] 所有坐标为整数
- [x] 无跨帧状态
- [x] 切点 9.420 距 downbeat ≤ 41.7ms
- [x] 本镜无歌词

## 5. Cost

浏览器内 16.3 ms/帧（320×180）；9.42 s = 226 帧，约 4 s 纯渲染。
