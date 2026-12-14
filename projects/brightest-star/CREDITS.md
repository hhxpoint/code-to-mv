# CREDITS — 夜空中最亮的星 · 像素 MV

## 歌曲

| 项 | 内容 |
|---|---|
| 曲名 | 夜空中最亮的星 |
| 演唱 / 录音 | 逃跑计划 |
| 词曲与录音版权 | 归原作者及版权方所有；本项目不主张任何权利 |
| 授权依据 | 用户声明已获授权、可公开发布（2026-12-14 口头确认，记录于 `project.yaml`） |
| 授权证明 | 由用户离线保管，不入库 |
| 音频 | `source/audio.wav`（用户提供，48 kHz 立体声，−14 LUFS 归一化）；不入库 |
| 歌词 | 不入库。`analysis/lyrics.json`、`analysis/lyrics.txt`、`scene/data.js` 均被 `.gitignore` 排除 |

## 画面

全部由 `scene/*.js` 程序绘制：原生 320×180、32 色、整数 6× 放大，没有使用任何外部图片、视频或他人像素素材。

| 资产 | 来源 | 许可证 |
|---|---|---|
| 调色板 `starlit-32` | `pipeline/presets/palettes/starlit-32.json`，本仓库原创整理 | MIT |
| 字体 Ark Pixel 12px | [ark-pixel-font](https://github.com/TakWolf/ark-pixel-font)，`site/assets/ark-pixel-12.woff2` | SIL OFL 1.1（`site/assets/ark-pixel-OFL.txt`） |
| 角色 / 场景 / 抖动 / 光效代码 | `projects/brightest-star/scene/` | MIT |

## 工具

| 工具 | 用途 | 许可证 |
|---|---|---|
| FFmpeg（npm `@ffmpeg-installer`） | 编码、响度检测、接触表 | LGPL/GPL |
| Playwright | 无头浏览器逐帧截图 | Apache-2.0 |
| beat_this | 节拍 / downbeat 分析 | MIT |
| faster-whisper | 歌词时间轴 | MIT |
| pypinyin | 歌词对齐辅助 | MIT |
| Python / Node.js | 胶水脚本 | PSF / MIT |

## 发布范围

- 展示站：`site/assets/brightest-star.mp4`（成片）与 `site/assets/brightest-star-poster.png`（封面）随 GitHub Pages 公开发布。
- 仓库内不含音频源文件、歌词文本、PNG 序列与无损中间产物；这些只存在于本地 `projects/brightest-star/out/`。
