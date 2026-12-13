# scene-core

一个可直接运行的像素场景样板：320×180、16 色、Bayer8 抖动、双缓冲、12fps 主体 + 24fps 粒子。

## 文件

| 文件 | 作用 |
|---|---|
| `scene.js` | 场景实现，暴露 `window.scene.renderAt(t)` |
| `index.html` | 浏览器预览（播放/拖动/整数缩放），`?export` 关闭预览循环 |
| `render.mjs` | Playwright 逐帧截图 → ffmpeg nearest 放大编码 |

## 预览

直接双击 `index.html`，或本地起服务（字体/脚本无跨域问题，双击即可）。

## 导出

```bash
npm i -D playwright
npx playwright install chromium        # 或复用本机 Chrome

node pipeline/scene-core/render.mjs --out out/scene-demo.mp4 --duration 12
# 已装 Chrome/Edge 时可跳过 chromium 下载：
node pipeline/scene-core/render.mjs --out out/scene-demo.mp4 --duration 12 --channel chrome
```

输出 1920×1080（6× nearest），同时生成 `out/contact.png` 接触表。

## 结构（照这个写新镜头）

```
renderAt(t)
├─ color.set(skyCache)          // 静态抖动天空，预计算
├─ light.fill(0)                // 加色光缓冲
├─ 每层：整数 pan = beatIndex * pxPerBeat
├─ drawFigure: step = floor(t*12) % 4   // 主体锁 12fps
├─ addLight: 星星/月光/尘埃      // 可超过调色板
└─ composite: clamp(color + light)
```

## 写新镜头时必须保持

1. `renderAt(t)` 对同一 `t` 输出完全相同的像素（不要在函数外改状态）。
2. 所有随 `t` 变化的位置先 `Math.round`。
3. 主体动画用 `floor(t * 12) / 12`；粒子可以每帧。
4. 随机数一律 `mulberry32(seed + index)`，不要 `Math.random()`。
5. 加色光只进 light buffer，不改 color buffer。
6. 新颜色先加进 `presets/palettes/`，不要在场景里写裸 hex。

## 接入真实歌曲

把 demo 的常量替换为分析结果：

```js
// 现在
const BEAT = 0.6;

// 生产：从 audio.json 注入（构建时或 fetch）
const BEAT_AT = (t) => beats[Math.max(0, upperBound(beats, t) - 1)];
const pan = beatIndexAt(t) * pxPerBeat;
```

`storyboard.yaml` 里每个 shot 对应一个 `renderShot<Id>(t)`，共用 `scene-core` 的绘图工具函数。
