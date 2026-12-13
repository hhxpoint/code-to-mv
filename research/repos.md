# 仓库调研（2026-12-14）

> Star 数来自 GitHub API 快照。许可证以仓库 LICENSE 为准，标「见仓库」的是未逐一核验。
> 收录标准：能实际用于「代码生成 MV」或其中的关键环节；纯演示、纯 AI 视频生成不计入主表。

## A. 成品 MV 源码（可直接读、可复刻）

| 仓库 | ★ | 技术栈 | 做了什么 | 可借鉴 |
|---|---|---|---|---|
| [mexicat/pdoom-video](https://github.com/mexicat/pdoom-video) | 4.1k | TS + three.js + bun | 全曲代码渲染，逐词卡拉 OK，Demucs + CTC + Whisper + 节拍分析，headless Chrome ×2 → ffmpeg | **本仓库的头号参考**：数据契约、运动模糊分块采样、scene 模块化 |
| [JohnHeibel/PDoomVideo](https://github.com/JohnHeibel/PDoomVideo) | 3.1k | JS | 最初的 Claude Opus 5.5 版本源码 | 分镜/风格圣经/提示词组织方式 |
| [Nyankomintsu/world-execute-me-lyric-mv](https://github.com/Nyankomintsu/world-execute-me-lyric-mv) | 654 | Canvas/WebGL | Mili《world.execute(me)》同人歌词 MV，逐帧代码渲染 | 聊天式叙事、极简配色、逐字节奏 |
| [EGSECDA/vocaloid-style-mv-pipeline](https://github.com/EGSECDA/vocaloid-style-mv-pipeline) | 345 | Canvas2D/WebGL2 + Blender | 日系手绘风歌词 MV，JIZURA 文字动效，横竖屏 | 文字动效、Blender toon 3D 混合 |
| [Joker-chichi/claude-mv-skill](https://github.com/Joker-chichi/claude-mv-skill) | 300 | JS | 手绘动画/歌词 MV 的 Claude skill | skill 的组织与阶段门禁 |
| [lintsinghua/paint-mv-skills](https://github.com/lintsinghua/paint-mv-skills) | 113 | p5.brush + headless Chrome | 水彩风 MV，沿用 PDoom 流程 | 笔触生成、纸张纹理 |
| [ledbetterljoshua/functional-emotions-video](https://github.com/ledbetterljoshua/functional-emotions-video) | 84 | JS + GPU | 自写 GPU 笔触渲染器，7 个并行章节 agent | 章节并行生产 |
| [bizarro/evangelion](https://github.com/bizarro/evangelion) | 35 | three.js + TS | EVA NERV 终端风 MV | HUD/终端视觉、界面即画面 |
| [jtydhr88/fate-pv](https://github.com/jtydhr88/fate-pv) | 13 | three.js | 贝多芬，乐谱驱动的古典 MV | 用乐谱/音符数据驱动画面 |
| [neelnanda-io/dont-go-quiet-on-me](https://github.com/neelnanda-io/dont-go-quiet-on-me) | 9 | JS + Suno | mech interp 历史主题手绘 MV | 叙事型 MV 的结构 |
| [JR-Morton/music-video-studio](https://github.com/JR-Morton/music-video-studio) | 6 | TS + GLSL | 歌曲分析 → 歌词对齐 → three.js/GLSL 引擎，含完整示例 | **结构最像教程**，适合通读 |
| [ayst-z/music-code-mv](https://github.com/ayst-z/music-code-mv) | 7 | Canvas2D/Three.js | headless Chrome / skia 引擎，AV1/HEVC 4K | 编码与确定性设计 |
| [Timcai06/clawd-mv](https://github.com/Timcai06/clawd-mv) | 2 | TS + three.js + Bun | 「Works on My Machine」代码 MV | 小体量完整示例 |

## B. 索引与技能库（用来持续发现新东西）

| 仓库 | ★ | 价值 |
|---|---|---|
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | 3.8k | 180 个仓库按类型整理、带安全评级，有独立 MV 分类 |
| [tuzhechen2005/opus-video-skills](https://github.com/tuzhechen2005/opus-video-skills) | 642 | 一手绘/动态排版技能合集 |
| [wish-motion/skills](https://github.com/wish-motion/skills) | 249 | `music-mv` 含 10 种代码画风 |
| [Yari-tuber/mv-director](https://github.com/Yari-tuber/mv-director) | 137 | 中文，歌词理解 + 节拍检测 + 代码 MV |
| [chanlyccc/VibeFilming](https://github.com/chanlyccc/VibeFilming) | 123 | 镜头路由到 Seedance/Blender/Three.js/WebGL |
| [ismoshushi/awesome-opus-video-skills](https://github.com/ismoshushi/awesome-opus-video-skills) | 44 | 只收开源可安装 skill |
| [AaronAust1n/awesome-video-skills](https://github.com/AaronAust1n/awesome-video-skills) | 19 | 「LLM 写代码 → 引擎渲染」分类清晰 |

## C. 渲染引擎

| 仓库 | ★ | 许可 | 备注 |
|---|---|---|---|
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 101.6k | Apache-2.0 | HTML 即视频，Agent 友好，确定性 |
| [OpenMontageInc/OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | 87.4k | 见仓库 | 大型 agentic 视频生产系统，参考其流水线拆分 |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 79.3k | Remotion License | React 视频，生态最成熟 |
| [midrender/revideo](https://github.com/midrender/revideo) | 4.3k | MIT | Motion Canvas 式生成器场景 |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | — | MIT | Revideo 的前身/灵感来源 |
| [DojoCodingLabs/remotion-superpowers](https://github.com/DojoCodingLabs/remotion-superpowers) | 212 | 见仓库 | Remotion 全流程 skill 集 |

## D. 像素风专用

| 仓库 | ★ | 用途 | 备注 |
|---|---|---|---|
| [aseprite/aseprite](https://github.com/aseprite/aseprite) | 41.5k | 精灵/动画编辑 + CLI | 二进制付费，EULA |
| [kitao/pyxel](https://github.com/kitao/pyxel) | 18.7k | Python 复古引擎 | MIT |
| [piskelapp/piskel](https://github.com/piskelapp/piskel) | 13.1k | 网页像素编辑器 | — |
| [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) | 12.6k | 244 个纯代码像素特效 + skill | **MIT，本仓库特效首选** |
| [Orama-Interactive/Pixelorama](https://github.com/Orama-Interactive/Pixelorama) | 11.4k | 像素美术工具 | MIT |
| [LibreSprite/LibreSprite](https://github.com/LibreSprite/LibreSprite) | 9.0k | Aseprite 自由分支 | GPL-2.0 |
| [PixiEditor/PixiEditor](https://github.com/PixiEditor/PixiEditor) | 8.2k | 通用 2D 编辑器 | — |
| [0x0funky/agent-sprite-forge](https://github.com/0x0funky/agent-sprite-forge) | 6.8k | Agent 生成 sprite sheet | 需人工筛 |
| [JannisX11/blockbench](https://github.com/JannisX11/blockbench) | 6.3k | 低多边形 3D + 像素贴图 | — |
| [KodyJKing/hello-threejs](https://github.com/KodyJKing/hello-threejs) | 453 | 3D 像素风 shader（描边/高光） | 3D 像素化参考 |
| [NullTale/LutLight2D](https://github.com/NullTale/LutLight2D) | 450 | 像素风 2D 光照 | Unity |
| [niccolofanton/dithering-shader](https://github.com/niccolofanton/dithering-shader) | 299 | R3F Bayer 抖动后处理 | 可直接移植 |
| [dmitrykurash/vhs-productions](https://github.com/dmitrykurash/vhs-productions) | 155 | 69 个 VHS/CRT/lens 滤镜 | 模拟信号质感 |
| [jess-hammer/2d-pixel-water-shader-godot](https://github.com/jess-hammer/2d-pixel-water-shader-godot) | 135 | 像素水面/trail | 水体质感 |
| [TheCodeTherapy/MAME-PSGS](https://github.com/TheCodeTherapy/MAME-PSGS) | 46 | CRT + 调色板近似 + 抖动 | 复古硬件色彩 |
| [sinedied/perfect-retroshaders](https://github.com/sinedied/perfect-retroshaders) | 32 | CRT/LCD/GB 着色器 | 扫描线参数 |
| [OutThisLife/crt-shader](https://github.com/OutThisLife/crt-shader) | 11 | three.js 多 pass CRT | 结构清晰 |
| [MalloyTheDev/aseprite-mcp](https://github.com/MalloyTheDev/aseprite-mcp) | 47 | 无头 Aseprite + 质检 | 像素级验证 |

## E. 音频 / MIR

| 仓库 | ★ | 许可 | 用途 |
|---|---|---|---|
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | 26.8k | BSD（见仓库） | 逐词时间戳 |
| [facebookresearch/demucs](https://github.com/facebookresearch/demucs) | 10.4k | MIT | 四轨分离（已归档，仍可用） |
| [CarlGao4/Demucs-Gui](https://github.com/CarlGao4/Demucs-Gui) | 1.2k | 见仓库 | Demucs 图形界面 |
| [CPJKU/beat_this](https://github.com/CPJKU/beat_this) | 522 | MIT | 节拍 + 强拍（SOTA 级） |
| [librosa/librosa](https://github.com/librosa/librosa) | — | ISC | 特征/onset/兜底 |
| [MTG/essentia](https://github.com/MTG/essentia) | — | **AGPL-3.0** | BPM/调性/响度 |
| [mir-aidj/all-in-one](https://github.com/mir-aidj/all-in-one) | — | 见仓库 | 结构分析 |
| [nomadkaraoke/python-audio-separator](https://github.com/nomadkaraoke/python-audio-separator) | — | MIT | 卡拉 OK 人声分离 |

## F. 中文像素字体

| 仓库 | ★ | 许可 | 字号 |
|---|---|---|---|
| [TakWolf/ark-pixel-font](https://github.com/TakWolf/ark-pixel-font) | 5.1k | OFL（见仓库） | 12/16px |
| [rektdeckard/departure-mono](https://github.com/rektdeckard/departure-mono) | 3.7k | OFL | 等宽 |
| [TakWolf/fusion-pixel-font](https://github.com/TakWolf/fusion-pixel-font) | 3.6k | OFL（见仓库） | 8/10/12px |
| [SolidZORO/zpix-pixel-font](https://github.com/SolidZORO/zpix-pixel-font) | 3.1k | 见仓库 | 12px |
| [quiple/galmuri](https://github.com/quiple/galmuri) | 486 | OFL | 多字号 |
| [wixette/dotted-chinese-fonts](https://github.com/wixette/dotted-chinese-fonts) | 445 | 见仓库 | 点阵 |
| [Gissio/font_Tiny5Mono](https://github.com/Gissio/font_Tiny5Mono) | 298 | 见仓库 | 5px 等宽 |

## G. 传统 VJ / 实时可视化

| 仓库 | ★ | 备注 |
|---|---|---|
| [projectM-visualizer/projectm](https://github.com/projectM-visualizer/projectm) | 4.6k | Milkdrop 兼容 |
| [jberg/butterchurn](https://github.com/jberg/butterchurn) | 2.0k | Milkdrop WebGL |
| [astrofox-io/astrofox](https://github.com/astrofox-io/astrofox) | 2.0k | 音频驱动动效 |
| [AlexVestin/musicvid.org](https://github.com/AlexVestin/musicvid.org) | 86 | 浏览器 VJ |
| [AlexVestin/WasmVideoEncoder](https://github.com/AlexVestin/WasmVideoEncoder) | 143 | 浏览器内 FFmpeg 编码 |
| [hydra-synth/hydra](https://github.com/hydra-synth/hydra) | — | Live coding 视觉 |
| [tidalcycles/strudel](https://github.com/tidalcycles/strudel) | — | Live coding 音乐 |

## 评估一个仓库是否能用

1. **最近 6 个月有提交**（看 `pushed_at`，不看 star）
2. **有可运行示例**，不是只有 README 截图
3. **许可证明确**，AGPL/GPL 要评估分发方式
4. **依赖可控**：不依赖已停止维护的包（如 PyPI 版 madmom）
5. **输出可验证**：能出 PNG 序列或可 diff 的产物
6. **失败可恢复**：能断点续渲、能单帧重渲

满足 4 条以上，才进工具库。
