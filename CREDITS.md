# Credits

本仓库包含**代码、文档、示例像素图与随展示站发布的成片**，不包含歌曲音频源文件与歌词文本；
`site/assets/` 下的字体为 OFL 授权，成片里的音频为用户声明已获授权后导出的成品。

## 代码

Copyright (c) 2026 hhxpoint — MIT License，见 [LICENSE](LICENSE)。

## 方法论与灵感来源

| 项目 | 借鉴内容 |
|---|---|
| [mexicat/pdoom-video](https://github.com/mexicat/pdoom-video) | 确定性逐帧、歌词卡点、headless 渲染、30 秒样片 |
| [JohnHeibel/PDoomVideo](https://github.com/JohnHeibel/PDoomVideo) | 分镜文档驱动、接触表评审、成本控制 |
| [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) | `frame = f(t)`、种子随机、双缓冲光效、`check.mjs` 质检思路 |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | HTML 可 seek 时间线的工程范式 |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | React 组件即视频的确定性模型 |
| [midrender/revideo](https://github.com/midrender/revideo) | 编程式场景与关键帧 |

以上项目各自保留其许可证；本仓库未复制其源代码。

## 工具

- [FFmpeg](https://ffmpeg.org/) — LGPL/GPL
- [Playwright](https://github.com/microsoft/playwright) — Apache-2.0
- [BeatThis](https://github.com/CPJKU/beat_this) — MIT
- [Demucs](https://github.com/facebookresearch/demucs) — MIT
- [WhisperX](https://github.com/m-bain/whisperX) — BSD-2-Clause

## 字体（不随仓库分发）

- [ark-pixel-font](https://github.com/TakWolf/ark-pixel-font) — OFL-1.1
- [fusion-pixel-font](https://github.com/TakWolf/fusion-pixel-font) — OFL-1.1
- [Zpix](https://github.com/SolidZORO/zpix-pixel-font) — OFL-1.1
- [Departure Mono](https://github.com/rektdeckard/departure-mono) — OFL-1.1

## 调色板

- night-16、cga — 本仓库原创整理
- starlit-32 — 本仓库原创整理（`pipeline/presets/palettes/starlit-32.json`）
- gameboy-dmg — 以 Nintendo Game Boy DMG 屏幕四色为参照（色彩本身不受版权保护，名称仅作风格说明）
- pico8 — PICO-8 官方色板，由 Lexaloffle 定义，仅作风格参照

## 成片（随展示站发布）

| 文件 | 说明 |
|---|---|
| `site/assets/brightest-star.mp4` | 《夜空中最亮的星》像素 MV 成片，含歌曲音频 |
| `site/assets/brightest-star-poster.png` | 封面静帧 |

词曲与录音版权归逃跑计划及版权方所有；仓库只收录用户声明已获授权后导出的成片，
音频源文件与歌词文本不入库。详见 [projects/brightest-star/CREDITS.md](projects/brightest-star/CREDITS.md)。

## 示例

`examples/smoke-frame.png`、`examples/smoke-contact.png` 由 `pipeline/smoke/render_smoke.py` 生成，属于本仓库代码产物，随 MIT 发布。
