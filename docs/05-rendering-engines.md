# 05 · 渲染引擎与确定性

三种引擎，同一套数据。选一个开工，其余作为备份。

## 0. 最重要的像素渲染策略

**在原生分辨率截图，最后用 ffmpeg 做最近邻整数放大。**

```
320×180 渲染 → PNG 序列 → ffmpeg scale=1920:1080:flags=neighbor → 成片
```

原因：

- 浏览器在 1920×1080 下渲染 320×180 canvas，缩放行为受 DPR、CSS、合成层影响，容易出半像素
- 原生截图体积小（约 1/36），渲染快，缓存友好
- ffmpeg `flags=neighbor` 是严格最近邻，结果可预测

CRT/VHS 这类必须在高分辨率做的效果，放到**第二遍**：把 PNG 序列按 1080p 最近邻载入，再跑 shader。

## 1. HyperFrames（HTML 原生，Agent 最友好）

- 仓库：https://github.com/heygen-com/hyperframes
- 许可：Apache-2.0
- 模型：一个 HTML 文件就是一个 composition；用 `data-*` 描述时间线；动画用 GSAP/CSS/Lottie/Three.js 等**可 seek** 的适配器

最小结构：

```html
<div id="stage"
     data-composition-id="pixel-mv"
     data-start="0"
     data-width="320"
     data-height="180">

  <canvas id="c" width="320" height="180"
          style="width:320px;height:180px;image-rendering:pixelated"></canvas>

  <script>
    const tl = gsap.timeline({ paused: true });
    // 注意：seek 驱动，不要 play()
    window.__timelines = { "pixel-mv": tl };
  </script>
</div>
```

接入我们的 `render(t)`：

```js
// scene.js 暴露 window.renderAt(t)
gsap.timeline({ paused: true })
  .to({ t: 0 }, {
    t: duration,
    duration,
    ease: 'none',
    onUpdate() { window.renderAt(this.targets()[0].t); }
  });
```

要点：

- 不要用 `requestAnimationFrame` 自驱；让引擎 seek
- 字体必须 `await document.fonts.ready`
- 音频用 `<audio data-start data-duration data-track-index>` 交给引擎混音
- 渲染命令以 `npx hyperframes --help` 为准；核心参数是 composition、fps、宽高、输出

适合：快速试风格、Agent 直接改 HTML、以 DOM/CSS 为主的排版型 MV。

## 2. Remotion（React，生态最成熟）

- 仓库：https://github.com/remotion-dev/remotion
- 许可：Remotion License（源码可见；商用规模有门槛，发布前核对）
- 模型：React 组件 + `useCurrentFrame()`；渲染器用 headless Chrome 逐帧截图，再编码

```tsx
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import { useEffect, useRef } from 'react';
import { renderScene } from './scene';

export const PixelMV: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    renderScene(ctx, frame / fps, 320, 180);
  }, [frame, fps]);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0b12' }}>
      <canvas ref={ref} width={320} height={180}
              style={{ width: 320, height: 180, imageRendering: 'pixelated' }} />
      <Audio src={staticFile('audio.wav')} />
    </AbsoluteFill>
  );
};
```

```tsx
<Composition
  id="PixelMV"
  component={PixelMV}
  durationInFrames={Math.round(214.37 * 24)}
  fps={24}
  width={320}
  height={180}
  defaultProps={{ duration: 214.37 }}
/>
```

渲染：

```bash
npx remotion render PixelMV out/frames \
  --sequence --image-format=png \
  --concurrency=4
```

要点：

- `--sequence` 出 PNG 序列，便于质检和二次后处理
- 用 `useCurrentFrame()`，不要用 `setInterval` 或 `requestAnimationFrame`
- 音频用 `<Audio>`，Remotion 负责混音；也可以先出无声帧，再用 ffmpeg 混音（更可控）
- three.js 用 `@remotion/three`，但记得 `frameloop="demand"` + 手动 `advance(t)`
- `--concurrency` 并行；因为 `frame = f(t)`，分片天然安全

适合：复杂交互组件、three.js、需要成熟音频/字幕工具链的项目。

## 3. Canvas2D + Playwright + ffmpeg（本仓库 scene-core）

- 依赖：Node + Playwright（或 puppeteer-core + 已装 Chrome）+ ffmpeg
- 模型：页面暴露 `window.renderAt(t)`，脚本逐帧调用并截图

```js
// render.mjs 核心逻辑
for (let f = start; f < end; f++) {
  const t = f / fps;
  await page.evaluate((t) => window.renderAt(t), t);
  const buf = await page.screenshot({
    clip: { x: 0, y: 0, width: 320, height: 180 },
  });
  fs.writeFileSync(`frames/${String(f).padStart(5, '0')}.png`, buf);
}
```

要点：

- `deviceScaleFactor: 1`，禁用 DPR
- `await document.fonts.ready` 后再开始
- 每帧等待一个 `requestAnimationFrame` 确保绘制完成（或在 `renderAt` 里同步绘制）
- 进度可断点续跑：跳过已存在的帧
- 分片：`--start 0 --end 1000`，多进程并行

这是 PDoomVideo 模式的简化版：headless Chrome 出帧 → ffmpeg 编码。它的优点是**完全可控**，缺点是要自己处理字体、资源、错误恢复。

### 3.1 零 ffmpeg 路线：WebCodecs + mp4-muxer

不想装 ffmpeg 时，可以让浏览器自己编码：

```
页面 renderAt(t) → canvas 320×180
  → drawImage 到 1920×1080 离屏 canvas（imageSmoothingEnabled=false）
  → new VideoFrame(canvas)
  → VideoEncoder(avc1.640028) → mp4-muxer → POST 回本地 Node → .mp4
```

- 必须跑在 **secure context**（`http://localhost` 或 https），`file://` 下 `VideoEncoder` 不存在
- H.264 编码来自 Chrome/Windows 的硬件或内置编码器；`VideoEncoder.isConfigSupported()` 先探测
- 目前只写**视频轨**；音轨仍建议用 ffmpeg 混流（或后续接 AudioEncoder + AAC）
- 关键帧每 2 秒一个；码率默认 `W*H*fps*0.12`，像素抖动多时可上调
- 实测：1920×1080、24fps，Chrome headless 约 200ms/帧，30 秒片约 2–3 分钟

本仓库 `pipeline/scene-core/render.mjs --encoder webcodecs` 即此路线；`--encoder auto` 优先 ffmpeg，缺失时自动回退。

> 另一个省事办法：`npm i @ffmpeg-installer/ffmpeg`，把 ffmpeg 二进制装进 `node_modules`，不污染系统 PATH，质量仍是 x264。

## 4. 确定性检查清单

逐帧渲染最常见的「同一份代码两次结果不同」来源：

| 来源 | 症状 | 修法 |
|---|---|---|
| 字体异步加载 | 前几帧字体错误/回退 | `await document.fonts.ready` |
| 图片未解码 | 首帧空白 | `await img.decode()` 预热 |
| `requestAnimationFrame` 驱动 | 帧率相关漂移 | 只由 `t` 驱动 |
| GSAP 默认 ticker | 依赖真实时间 | `tl.pause(); tl.time(t)` |
| CSS transition/animation | 无法精确 seek | 改用延迟驱动或 JS |
| WebGL 首帧编译 | 第一帧黑/慢 | 预热渲染一帧丢弃 |
| canvas 平滑 | 边缘发糊 | 每次 resize 后 `imageSmoothingEnabled = false` |
| 随机 | 每次不同 | 种子 RNG |
| 浮点累积 | 长时间后偏移 | 每帧从 `t` 重新计算，不累加 |
| 音频解码延迟 | 音画不同步 | 先出无声帧，ffmpeg 统一混音 |

验收方法：同一帧渲染两次，做像素 diff，必须为 0。

## 5. 音频同步的两种做法

**A. 引擎混音**（HyperFrames/Remotion/Revideo）

- 简单，音画由引擎保证
- 风险：不同版本编码器可能有毫秒级差异

**B. 先出无声帧，再 ffmpeg 混音**（推荐用于交付）

```bash
ffmpeg -framerate 24 -i frames/%05d.png \
  -i source/audio.wav \
  -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -preset slow -crf 14 -tune animation -pix_fmt yuv420p \
  -c:a aac -b:a 320k -shortest -movflags +faststart \
  out/final.mp4
```

优点：帧序列可反复质检、可换编码参数、可加字幕轨；音画偏移由一个命令决定，可精确到采样点。

## 6. 像素编码参数

| 参数 | 建议 | 原因 |
|---|---|---|
| `-crf` | 14–16 | 太低浪费码率，太高吃掉抖动纹理 |
| `-tune` | `animation` | x264 对平坦色块/线条更友好 |
| `-pix_fmt` | `yuv420p` | 兼容性 |
| `-preset` | `slow` | 像素画编码不慢，值得 |
| 关键帧 | 默认即可 | 卡点靠剪辑，不靠关键帧 |
| 4K | 原生 12× 渲染 | 不要 1080p 上采样 |

## 7. 性能参考

| 场景 | 320×180 / 24fps | 备注 |
|---|---|---|
| Canvas2D 静态场景 | > 200 fps | 瓶颈在截图 IO |
| Canvas2D + 粒子 | 60–150 fps | 粒子数 < 2000 |
| three.js 简单场景 | 30–100 fps | 正交相机、无阴影 |
| three.js + 后处理 | 10–40 fps | 原生分辨率跑 shader |
| CRT 后处理（1080p） | 5–20 fps | 第二遍，只跑一次 |

3 分钟 / 24fps = 4320 帧。按 30fps 渲染约 2.5 分钟；加 4K CRT 可能到 30–60 分钟。

## 8. 选型速查

| 你的情况 | 选 |
|---|---|
| 想让 Agent 直接写页面、快速迭代 | HyperFrames |
| 要 React 组件、three.js、成熟工具链 | Remotion |
| 要 MIT、完全掌控、最小依赖 | Canvas2D + Playwright |
| 已有 Blender 资产 | Blender 渲染 PNG 序列，再进同一套编码/质检 |
| 需要 4K CRT | 原生渲染 → 最近邻放大 → 第二遍 shader |

无论选哪个，**数据契约不变，成片标准不变**。
