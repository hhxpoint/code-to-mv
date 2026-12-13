# 拆解 · PDoomVideo：一支「代码 MV」如何做到成片级

> 对象：[mexicat/pdoom-video](https://github.com/mexicat/pdoom-video)（4.1k★）
> 歌曲《I'm Upping My P(doom)》，132.007 BPM。作者用 Claude Opus 5.5 在 Claude Code 里完成概念、分析、渲染器、每个场景和渲染。

## 1. 骨架：确定性是第一性

- 每帧是歌曲时间的确定性函数
- 浏览器实时预览与离线 1080p60 / 4K 导出**逐帧一致**
- 因此可以：双实例并行、断点续渲、单帧重渲、回归对比

这不是「工程洁癖」，而是长渲染（4K 约 57 分钟）能反复迭代的前提。

## 2. 音频侧：三重证据

```
Demucs htdemucs_ft  →  四轨
karaoke 模型        →  干净主唱（audio-separator / mel-band-roformer）
CTC 强制对齐        →  词级时间
Whisper             →  交叉校验
Beat/downbeat/onset →  节拍网格
loudness envelope   →  画面亮度/能量
```

产物只有两个文件：

- `data/lyrics.json`：词级、部分音节级时间
- `data/audio.json`：132.007 BPM、beats、downbeats、sections、drum/vocal onsets、loudness

**可借鉴**：不要在下游代码里反复读音频；一次性产出 JSON，之后所有模块只读 JSON。

## 3. 结构：一个镜头一个模块

`src/scenes/` 下 17 个 plate 模块：

```
open, loss, prompt, hook, room, shoggoth, spacetime, ascent,
bureau, leftturn, paperclips, fuse, stack, dense, loom, ilya, outro
```

- 每个场景是一个独立模块，有自己的调色板、构图、动效
- `src/timeline.ts` 把场景窗口锚定到歌词行，并吸附到节拍网格
- 场景之间只通过共享 motif（线条、字体、HUD）保持统一

**可借鉴**：分镜不是一张图，而是「模块 + 时间窗口 + 共享母题」。

## 4. 视觉系统

- 后处理：bloom、halation、grain
- 排版：Archivo、IBM Plex Mono、Cormorant Garamond + **单笔画 plotter 字体**（Hershey）
- GPU 线批处理、HUD
- 逐词卡拉 OK 字体动画

**像素风改造**：

| 原效果 | 像素化做法 |
|---|---|
| bloom | 原生分辨率小半径，阈值更高 |
| halation | 只在光缓冲做 1–2px 扩散 |
| grain | 固定蓝噪声纹理，2–5%，禁止逐帧随机 |
| plotter 字体 | 保留！单笔画字体天然适合 1px 线 |

## 5. 运动模糊：分块自适应子帧

这是整支片子「贵气」的来源之一：

- 每帧是多个子帧的平均，子帧分布在 0.2 帧的「快门」内
- 按 32×32 瓦片自适应采样：静止 12、普通运动 36、快速甩镜 108/324
- 瓦片在「再加子帧也不会改变超过 3/255」时停止
- 快速物体经过静止背景时，只为物体付费

**像素风注意**：不要全片开运动模糊。低分辨率下模糊会毁掉像素边缘。只在：

- 快速甩镜（1–2 帧）
- 冲击瞬间的拖影
- 段落转场的速度线

使用，且采样数 ≤ 4–8。

## 6. 渲染管线

```
headless Chrome ×2  →  raw frames over WebSocket  →  单个 ffmpeg（按序）
```

- `--chunk 8`，两个 worker 交替
- 等编码的帧先放内存（1GB），再落盘（20GB）
- 轻场景让第二个 worker 填空，重场景一个就够

**可借鉴**：出帧与编码解耦；顺序由帧号保证，不靠时间。

## 7. 成本基线

| 项目 | 数值 |
|---|---|
| 4K 全片（M5 Pro） | ~57 分钟 |
| 内存峰值 | ~23 GB |
| 4K CRF16 码率 | ~670 Mbps（13 GB） |
| 4K CRF20 码率 | ~230 Mbps |
| 1080p60 | 常规消费级机器可跑 |

像素风的优势：原生 320×180，渲染量约为 1080p 的 1/36，同样的机器可以快一个数量级。

## 8. 文档即产品

仓库里有两份关键文档：

- `docs/TREATMENT.md`：概念、风格圣经、逐 plate 处理
- `docs/ENGINE.md`：引擎与场景 API、运动模糊原理

**这是最容易被忽略、也最值得抄的一点**：先写「这部片是什么」，再写代码。Agent 需要风格圣经，否则每个镜头都会漂移。

## 9. 移植到像素风的检查表

- [ ] 沿用 `lyrics.json` / `audio.json` 契约
- [ ] 场景模块化，一个镜头一个文件
- [ ] 原生 320×180，整数放大
- [ ] 调色板按段落切换，不按镜头
- [ ] 运动模糊只用于甩镜/冲击
- [ ] 光效在原生分辨率做
- [ ] 30 秒 proof + 接触表门禁
- [ ] 先写 TREATMENT，再写代码
