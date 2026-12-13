# 01 · 工具库与选型

> 快照日期：2026-12-14。Star 数来自 GitHub API。许可证以仓库为准。

选型原则：**稳定 > 流行 > 功能多**。一个能跑三年的工具，胜过一个功能多但半年不维护的工具。

## S 级：核心渲染引擎（三选一）

| 工具 | ★ | 许可证 | 作者模型 | 适合 | 风险 |
|---|---|---|---|---|---|
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 101.6k | Apache-2.0 | 原生 HTML + data 属性 + GSAP/CSS/Three.js 适配器 | Agent 直接写 HTML；无构建步骤；确定性 | 较新，生态仍在扩张 |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 79.3k | Remotion License（源码可见，商用有门槛） | React 组件 + `useCurrentFrame()` | 复杂组件、three.js、音频工具链成熟 | 需要打包；商用需核对许可 |
| [midrender/revideo](https://github.com/midrender/revideo) | 4.3k | MIT | TypeScript 生成器函数场景 | 想要 Motion Canvas 式时间线、零依赖核心 | 社区较小 |

**默认选择**：

- 想最快出片、让 Agent 直接改 HTML → **HyperFrames**
- 需要 React 组件生态、three.js、成熟音频同步 → **Remotion**
- 需要完全掌控时间线、MIT 许可 → **Revideo**

三者的共同点：headless Chrome 逐帧 seek + FFmpeg 编码，输入相同则输出相同。

## S 级：画面底座

| 工具 | ★ | 许可证 | 用途 |
|---|---|---|---|
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | — | MIT | 3D 场景、正交相机、shader 后处理 |
| Canvas2D | 浏览器内置 | — | 2D 像素画布、文字、精灵 |
| [pixijs/pixijs](https://github.com/pixijs/pixijs) | — | MIT | WebGL 2D 精灵引擎，适合大量 sprite |
| [patriciogonzalezvivo/glslViewer](https://github.com/patriciogonzalezvivo/glslViewer) | — | GPL-3.0 | 离线跑 shader（备选） |

## A 级：像素风专用

| 工具 | ★ | 许可证 | 用途 | 备注 |
|---|---|---|---|---|
| [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) | 12.6k | MIT | 244 个纯代码像素特效，含 `frame = f(t)` 核心、种子随机、color/light 双缓冲 | **本仓库像素特效首选** |
| [niccolofanton/dithering-shader](https://github.com/niccolofanton/dithering-shader) | 299 | 见仓库 | R3F 有序抖动后处理 | 可直接移植到 three.js |
| [sinedied/perfect-retroshaders](https://github.com/sinedied/perfect-retroshaders) | 32 | 见仓库 | CRT/LCD/Game Boy 着色器 | 参考其扫描线与像素网格 |
| [OutThisLife/crt-shader](https://github.com/OutThisLife/crt-shader) | 11 | 见仓库 | three.js 多 pass CRT | 结构清晰，易改 |
| [TheCodeTherapy/MAME-PSGS](https://github.com/TheCodeTherapy/MAME-PSGS) | 46 | 见仓库 | CRT + 调色板近似 + 抖动 | 复古硬件色彩参考 |
| [dmitrykurash/vhs-productions](https://github.com/dmitrykurash/vhs-productions) | 155 | 见仓库 | 69 个模拟视频滤镜（VHS/CRT/lens） | 适合做「信号坏掉」的段落 |
| [KodyJKing/hello-threejs](https://github.com/KodyJKing/hello-threejs) | 453 | 见仓库 | 3D 像素风 shader（干净描边 + 边缘高光） | 3D 物体像素化参考 |
| [NullTale/LutLight2D](https://github.com/NullTale/LutLight2D) | 450 | 见仓库 | 像素风 2D 光照/LUT | 光照思路可移植 |

## A 级：音频分析（MIR）

| 工具 | ★ | 许可证 | 用途 | 备注 |
|---|---|---|---|---|
| [CPJKU/beat_this](https://github.com/CPJKU/beat_this) | 522 | MIT | 节拍 + 强拍跟踪（ISMIR 2024 SOTA 级） | **首选**，无需 DBN 后处理 |
| [facebookresearch/demucs](https://github.com/facebookresearch/demucs) | 10.4k | MIT | 四轨分离（人声/鼓/贝斯/其他） | 用 `htdemucs_ft` |
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | 26.8k | BSD（见仓库） | 逐词时间戳 ASR | 中文用 `large-v3` |
| [librosa/librosa](https://github.com/librosa/librosa) | — | ISC | 特征、onset、chroma、节拍兜底 | Python 标准工具 |
| [MTG/essentia](https://github.com/MTG/essentia) | — | **AGPL-3.0** | BPM/调性/响度/舞曲感 | AGPL，分发前注意 |
| [mir-aidj/all-in-one](https://github.com/mir-aidj/all-in-one) | — | 见仓库 | 结构分析（主歌/副歌/桥段） | 可选，能量法可替代 |
| [audioshake/audio-separator](https://github.com/nomadkaraoke/python-audio-separator) | — | MIT | 卡拉 OK 人声分离（MDX/VR） | 需要干净人声时用 |

## A 级：字体（中日韩像素字体是关键）

| 字体 | ★ | 许可证 | 字号 | 用途 |
|---|---|---|---|---|
| [TakWolf/ark-pixel-font](https://github.com/TakWolf/ark-pixel-font) | 5.1k | OFL（见仓库） | 12 / 16 px | **中文歌词首选**，黑体风格 |
| [TakWolf/fusion-pixel-font](https://github.com/TakWolf/fusion-pixel-font) | 3.6k | OFL（见仓库） | 8 / 10 / 12 px | 小字号、混排 |
| [SolidZORO/zpix-pixel-font](https://github.com/SolidZORO/zpix-pixel-font) | 3.1k | 见仓库 | 12 px | 经典中文像素字体 |
| [rektdeckard/departure-mono](https://github.com/rektdeckard/departure-mono) | 3.7k | OFL | 等宽 | 英文/数字、HUD |
| [quiple/galmuri](https://github.com/quiple/galmuri) | 486 | OFL | 多字号 | 任天堂 DS 风格 |
| [wixette/dotted-chinese-fonts](https://github.com/wixette/dotted-chinese-fonts) | 445 | 见仓库 | — | 点阵中文，特殊气质 |

规则：**只用字体的原生字号**（12px 就用 12px），整数定位，关闭抗锯齿。

## B 级：美术与资产

| 工具 | ★ | 许可证 | 用途 | 备注 |
|---|---|---|---|---|
| [aseprite/aseprite](https://github.com/aseprite/aseprite) | 41.5k | EULA（二进制付费） | 精灵/动画编辑，CLI 导出 | 行业标准，但非自由软件 |
| [LibreSprite/LibreSprite](https://github.com/LibreSprite/LibreSprite) | 9.0k | GPL-2.0 | Aseprite 的自由分支 | 免费替代 |
| [Orama-Interactive/Pixelorama](https://github.com/Orama-Interactive/Pixelorama) | 11.4k | MIT | 像素美术多功能工具 | 支持 Web |
| [piskelapp/piskel](https://github.com/piskelapp/piskel) | 13.1k | 见仓库 | 网页精灵编辑器 | 轻量 |
| [JannisX11/blockbench](https://github.com/JannisX11/blockbench) | 6.3k | 见仓库 | 低多边形 3D + 像素贴图 | 做 3D 道具再像素化 |
| [kitao/pyxel](https://github.com/kitao/pyxel) | 18.7k | MIT | Python 复古游戏引擎 | 适合交互式像素原型 |
| [0x0funky/agent-sprite-forge](https://github.com/0x0funky/agent-sprite-forge) | 6.8k | 见仓库 | Agent 生成 sprite sheet | 产出需人工筛 |
| [MalloyTheDev/aseprite-mcp](https://github.com/MalloyTheDev/aseprite-mcp) | 47 | 见仓库 | 无头驱动 Aseprite 的 MCP | 可做像素级质检 |

## B 级：传统 VJ / 实时可视化（参考，不作为主引擎）

| 工具 | ★ | 用途 |
|---|---|---|
| [projectM-visualizer/projectm](https://github.com/projectM-visualizer/projectm) | 4.6k | Milkdrop 兼容可视化库 |
| [jberg/butterchurn](https://github.com/jberg/butterchurn) | 2.0k | Milkdrop 的 WebGL 实现 |
| [astrofox-io/astrofox](https://github.com/astrofox-io/astrofox) | 2.0k | 音频驱动动效应用 |
| [AlexVestin/musicvid.org](https://github.com/AlexVestin/musicvid.org) | 86 | 浏览器 VJ + shader + WASM 编码 |
| [hydra-synth/hydra](https://github.com/hydra-synth/hydra) | — | Live coding 视觉 |
| [tidalcycles/strudel](https://github.com/tidalcycles/strudel) | — | Live coding 音乐/节奏 |

这些工具擅长「实时、即兴、长镜头」，不擅长「精确卡点的叙事 MV」。作为质感参考和段落实验非常有用。

## 不推荐 / 慎用

| 项目 | 原因 |
|---|---|
| Spleeter | 已被 Demucs 全面超越，维护停滞 |
| madmom（PyPI 版） | 只支持 Python<3.10、numpy<1.20；用 BeatThis 替代 |
| 通用「AI 视频生成」模型做像素风 | 时序不稳定、像素会「融化」，无法精确卡点 |
| 直接对高清素材加马赛克 | 只能到 L2，且抖动/边缘不可控 |

## 一条最小可用组合

```
BeatThis（节拍）+ Demucs（分轨）+ WhisperX（歌词）
        ↓
HyperFrames 或 Remotion（逐帧渲染）
        ↓
pixelfx 的确定性特效思路 + 自写 Canvas2D 场景
        ↓
ffmpeg（编码/混音）+ 接触表质检
```

这套组合全部开源、可本地运行、可确定复现。
