# scene-core

一个可直接运行的像素场景样板：320×180、16 色、Bayer8 抖动、双缓冲、12fps 主体 + 24fps 粒子。

## 文件

| 文件 | 作用 |
|---|---|
| `scene.js` | 场景实现，暴露 `window.scene.renderAt(t)` |
| `index.html` | 浏览器预览（播放/拖动/整数缩放），`?export` 关闭预览循环 |
| `render.mjs` | 双后端导出：ffmpeg 截图编码 / WebCodecs 浏览器内编码 |
| `export.html` + `export.js` | WebCodecs 导出页：VideoEncoder + mp4-muxer，零 ffmpeg |
| `check.mjs` | 质检：确定性、调色板、不透明、帧耗时、未播种随机 |

## 预览

直接双击 `index.html`，或本地起服务（字体/脚本无跨域问题，双击即可）。

## 导出

```bash
npm i          # 含 playwright + @ffmpeg-installer/ffmpeg + mp4-muxer
# 没有 Chrome 时再装 Playwright 自带 Chromium：
npx playwright install chromium

# 默认：自动选后端。有 ffmpeg（系统或 npm 自带）就用 ffmpeg
node pipeline/scene-core/render.mjs --out out/scene-demo.mp4 --duration 12

# 指定后端
node pipeline/scene-core/render.mjs --encoder ffmpeg     --out out/a.mp4 --duration 12
node pipeline/scene-core/render.mjs --encoder webcodecs  --out out/b.mp4 --duration 12

# 混入音轨（仅 ffmpeg 后端）
node pipeline/scene-core/render.mjs --audio projects/x/source/audio.wav --duration 30
```

| 后端 | 原理 | 画质/能力 | 依赖 |
|---|---|---|---|
| `ffmpeg` | 逐帧 PNG → x264 CRF 15 + AAC 192k | 最好，可控，支持音频 | ffmpeg 二进制（系统或 npm） |
| `webcodecs` | 浏览器 `VideoEncoder` → `mp4-muxer` | 够用，硬件编码快，**仅视频轨** | Chromium + localhost |
| `auto` | 优先 ffmpeg，缺失时回退 WebCodecs | — | — |

输出默认 1920×1080（6× nearest），ffmpeg 后端同时生成 `out/contact.png` 接触表；WebCodecs 后端在页面内拼接触表后一并保存。

## 质检

```bash
node pipeline/scene-core/check.mjs              # 自动复用本机 Chrome
node pipeline/scene-core/check.mjs --channel msedge
```

检查项：画布尺寸、`t` 重复渲染像素一致、基础颜色全部落在调色板内、alpha 全 255、单帧耗时、源码中没有 `Math.random` / `Date.now`。失败返回非零。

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

`renderAt(t, { light: false })` 跳过加色缓冲，供质检读取纯调色板像素。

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
