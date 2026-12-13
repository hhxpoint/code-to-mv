# 拆解 · pixelfx：像素特效的工业级做法

> 对象：[patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)（12.6k★，MIT）
> 244 个纯代码像素特效 + 一个 Claude Code skill。方法源自 Hugo Duprez 的「code is clay, trust your eyes, feed your references」。

## 1. 两条铁律

### 纯特效：`draw(p, t, o)`

```js
// 给定时间 t，直接算出这一帧，不依赖上一帧
export function draw(p, t, o) { /* ... */ }
```

- 循环天然无缝：`t` 取模即可
- 任意帧可单独渲染
- 并行/续渲/回归测试全部成立

### 模拟特效：`create(o)` + 固定步长

```js
const fx = create(o);
fx.update(dt);   // 以 120Hz 固定步长推进
```

火花、烟、碎片需要真实物理，但步长和种子固定，所以仍然可复现。

## 2. 双缓冲：颜色 + 光

```js
frame.color  // 不透明像素：实色 / 抖动 / 真半透明
frame.light  // 加色光：最后叠加
```

- 热的东西看起来热，是因为它有 light
- 像素画最容易「平」，light buffer 是最便宜的解法
- 光可以超出调色板，形成「过曝」的瞬间

**移植建议**：像素 MV 里所有火光、霓虹、月光、冲击闪白都走 light buffer，不要直接改 color。

## 3. 种子随机

```js
// 所有随机数来自 effect 的 seed
// frame 40 永远是同一个 frame 40
```

- 同一个特效换位置/换调色板，形态不变
- 渲染两次，像素 diff 为 0
- 可以用 seed 做「同一特效的 5 个变体」，让导演挑

## 4. 调色板即参数

```js
createFx(frostNova, {
  palette: ['#102','#215','#43a','#8cf','#cff','#fff']
});
```

- 特效代码不写死颜色，只写「暗→亮的 ramp」
- 同一团火可以是蓝色、粉色、绿色
- 对 MV 极其有用：**副歌换调色板，特效不用改**

## 5. 表演（acting）：让特效「打得到人」

```js
export const act = {
  poses: [
    [-0.55, GUARD],        // 在特效开始前就起手
    [-0.3,  WIND_UP],
    [0,     CUT, "snap"],  // snap：保持上一姿势，在关键帧跳变
    [0.06,  FOLLOW_THROUGH, "snap"],
    [0.86,  GUARD],
  ],
  hits: [{ t: 0.06, stop: 0.14, shake: 0.18, amp: 2, push: 2.8 }],
};
```

关键洞察：

- **预备**（wind-up）让观众预期
- **接触冻结**（stop 0.14s）产生重量
- **目标反应**（push/shake）让打击有对象
- 一个孤立特效只是贴纸；有身体参与才是动作

**移植建议**：MV 里的「冲击」不一定是打斗。鼓点重击、镜头撞击、文字砸落，都可以套这个四段式：预备 → 冻结 → 跟随 → 恢复。

## 6. 帧率分层

- 角色姿势：**12fps** 步进（手绘感）
- 粒子/光：**全帧率**（生命力）
- 骨架是 3D 的，固定骨长，扁平色调 + 一条干净墨线（Dead Cells 式）
- 24×38 的灰色假人是刻意的：让观众看动作，不看角色设计

**移植建议**：像素 MV 的主体（人影、手、建筑）用 12fps；雨、雪、火星、光斑用 24/60fps。这种「混合帧率」是 16-bit 动画的隐藏秘诀。

## 7. 质检工具链（最值得抄）

```bash
node tools/new.mjs arcane/my-spell      # 生成可运行的起点
node tools/render.mjs arcane/my-spell   # 出 contact.png（接触表）
node tools/check.mjs arcane/my-spell    # 检查：溢出、接缝、未播种随机、慢帧
node tools/act.mjs arcane/my-spell      # 按 12fps 连续步进看动作
node tools/sheets.mjs                   # 全库导出 sprite sheet
```

`check.mjs` 检查的四件事，正好是像素动画的四大坑：

| 检查 | 对应问题 |
|---|---|
| 溢出（spills） | 像素画到画布外，放大后穿帮 |
| 接缝（seams） | 循环首尾不接 |
| 未播种随机 | 每次渲染不同 |
| 慢帧 | 某一帧性能尖峰，破坏实时预览 |

**移植建议**：在 `pipeline/scene-core` 里实现同名的 `check`：帧尺寸、循环接缝、颜色数、单帧耗时。

## 8. 工作循环

> draft → render → **look** → refine

- 先出接触表，用眼睛看
- 只修「最差的那一处」
- 再看，再修
- 不靠参数网格搜索，靠视觉判断

这与 PDoomVideo 的「30 秒 proof + 接触表」是同一个方法论：**看，是最重要的一步**。

## 9. 对像素 MV 的直接用法

1. `npm i github:patch-gg/pixelfx`
2. 在场景里 `createFrame(320,180)`，把特效 `draw` 进 frame
3. `composite()` 后 `putImageData` 到 canvas
4. 用 `tools/render.mjs --sheet` 导出 sprite sheet，交给 Remotion/HyperFrames 当素材
5. 用 `palette` 参数做段落换色
6. 用 `act` 的时序思想写「鼓点冲击」

注意：pixelfx 的坐标系和 pivot 是它自己的；接入前先读 `docs/AUTHORING.md`，不要凭感觉摆位置。

## 10. 一句话总结

**把特效当「有时间的纯函数 + 有身体的表演 + 有预算的颜色」来设计。**
