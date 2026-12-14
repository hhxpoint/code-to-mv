# code-to-mv

> 用代码把一首歌做成 MV。每一帧都是时间的函数，每一个像素都是画出来的。

**[→ 在线展示站：hhxpoint.github.io/code-to-mv](https://hhxpoint.github.io/code-to-mv/)**（源码在 [`site/`](site/)，加作品见 [site/README.md](site/README.md)）

这是一个可复用的「代码 → 音乐视频」工作台，重点在 **像素风（pixel art）**：

- **工具库**：经过筛选、标注稳定性与许可证的开源工具，不堆砌
- **流水线**：音频分析 → 分镜 → 逐帧渲染 → 质检 → 发布，带明确的数据契约
- **像素制作圣经**：原生分辨率、限色板、有序抖动、CRT、逐帧节奏
- **Agent Skill + 提示词**：让编码 Agent 能直接开工，而不是从零试错
- **零依赖冒烟测试**：Python 标准库就能出图，先验证环境再装大件

## 为什么是像素风

像素风不是「加个马赛克滤镜」。真正的质感来自一组约束：

1. **低分辨率原生画布**（如 320×180），最后整数倍放大到 1080p / 4K
2. **有限调色板**（8–32 色，3–5 条色阶），靠抖动而非渐变过渡
3. **低帧率作画**（角色 8–12fps），粒子与光效全帧率
4. **像素级运动约束**：整数位移、像素对齐镜头、禁止亚像素抖动
5. **双缓冲光效**：颜色缓冲 + 加色光缓冲，让火、霓虹、月光「亮」起来

这些约束同时带来好处：渲染快、可确定复现、风格统一、在手机上依然清晰。

## 快速开始

```bash
# 1. 环境自检（不安装任何东西）
python toolkit/env_check.py

# 2. 零依赖冒烟测试：生成像素测试帧 + 接触表 + PNG
python pipeline/smoke/render_smoke.py

# 3. 浏览器里实时预览场景核心
#    直接打开 pipeline/scene-core/index.html
#    或本地起服务：python -m http.server 8080

# 4. 可选：逐帧渲染成片（1920×1080）
npm i
# Playwright 会自动复用本机 Chrome；没有 Chrome 时再执行：
# npx playwright install chromium

node pipeline/scene-core/render.mjs --out out/scene-demo.mp4 --duration 12
# 零 ffmpeg 路线（浏览器内 WebCodecs 编码，仅视频）：
node pipeline/scene-core/render.mjs --encoder webcodecs --out out/scene-demo-wc.mp4 --duration 12
# 混入音轨（需要 ffmpeg 后端）：
node pipeline/scene-core/render.mjs --audio song.wav --out out/song.mp4 --duration 60

# 5. 场景质检（确定性 / 调色板 / 帧耗时 / 未播种随机）
node pipeline/scene-core/check.mjs
```

产物：`examples/smoke-contact.png`（接触表）、`examples/smoke-frame.png`（单帧）。

![smoke contact sheet](examples/smoke-contact.png)

## 三条主要路线

| 路线 | 适用 | 引擎 | 说明 |
|---|---|---|---|
| **A. HTML 原生** | 最快开工，Agent 友好 | [HyperFrames](https://github.com/heygen-com/hyperframes) | HTML + data 属性 + GSAP/Canvas，headless Chrome + FFmpeg，确定性 |
| **B. React 生态** | 复杂组件、three.js | [Remotion](https://github.com/remotion-dev/remotion) | React 组件即视频，`useCurrentFrame()`，音频/3D 生态成熟 |
| **C. 零依赖 Canvas** | 完全可控、最小依赖 | Canvas2D + Playwright + ffmpeg | `pipeline/scene-core/` 提供 `render(t)` 场景核心 |

三者共享同一套数据契约和质检标准，随时可以换引擎而不重做分镜。

## 目录

```
docs/         方法论：工具选型、流水线、像素工艺、质检、发布
research/     仓库调研与成品质感拆解（PDoomVideo / pixelfx）
prompts/      可直接喂给编码 Agent 的分阶段提示词
skills/       Agent Skill（pixel-mv 主技能，code-to-mv 总入口）
toolkit/      工具清单 manifest、环境自检、安装说明
pipeline/     分析脚本、场景核心、冒烟测试、预设
projects/     每首歌一个工作区（音频不入库）
examples/     冒烟测试与示例产物
```

## 数据契约

所有引擎只认这三个文件，换引擎不改数据：

```
projects/<song>/
├── source/audio.wav          # 统一 48kHz / 立体声
├── analysis/
│   ├── audio.json            # bpm, beats[], downbeats[], onsets[], sections[], loudness[]
│   └── lyrics.json           # lines[].words[] 逐词时间戳
├── storyboard.yaml           # 镜头列表，时间码吸附到节拍网格
└── out/                      # 渲染产物（gitignore）
```

字段定义见 [`docs/02-pipeline.md`](docs/02-pipeline.md)。

## 工作流（硬性门禁）

1. **30 秒样片**：先做一段 30s proof，不许直接全片渲染
2. **接触表**：每个镜头出静帧接触表，人工/Agent 评审
3. **全片渲染**：只有样片通过才进入全片
4. **质检**：像素抖动、调色板一致性、字幕安全区、响度
5. **发布**：导出规格 + 版权清单

这是 PDoomVideo、paint-mv-skills 等项目验证过的节奏，能避免「渲染 50 分钟后发现风格不对」。

## 当前状态

- [x] 工具调研与选型（2026-12-14 快照）
- [x] 像素工艺文档与调色板预设
- [x] 场景核心（Canvas2D，`frame = f(t)`）与浏览器预览
- [x] 零依赖冒烟测试（PNG 接触表输出）
- [x] 纯 Python 节拍估计（无第三方依赖）
- [x] 浏览器逐帧渲染（Playwright + Chrome，native → nearest 放大）
- [x] ffmpeg 免系统安装（npm 自带二进制）与 AAC 音轨混流
- [x] WebCodecs 零 ffmpeg 导出（H.264 / MP4，视频轨）
- [x] 场景质检：确定性、调色板、帧耗时、未播种随机
- [x] Agent Skill 与分阶段提示词
- [x] CI：环境检查 + 节拍自测 + 冒烟渲染 + 场景质检 + 1s 成片
- [x] 首个正式作品：《夜空中最亮的星》像素 MV（用户声明已获授权，2026-12-14；见 [`projects/brightest-star/`](projects/brightest-star/)）
- [ ] Remotion / HyperFrames 模板安装与实测
- [ ] 歌词强制对齐（WhisperX / CTC）本地验证

## 素材与许可证

- 代码：MIT，见 [`LICENSE`](LICENSE)
- **歌曲与歌词不入库**，版权归各自作者；只处理你拥有或已获授权的音频
- 引用的第三方工具/字体/调色板各自保留原许可证，见 [`research/repos.md`](research/repos.md) 与 [`pipeline/presets/fonts.md`](pipeline/presets/fonts.md)

## 致谢

方法论深受以下开源项目启发：

- [mexicat/pdoom-video](https://github.com/mexicat/pdoom-video)：确定性逐帧、歌词卡点、headless 渲染管线
- [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)：`frame = f(t)`、种子随机、双缓冲光效、接触表质检
- [takwolf/ark-pixel-font](https://github.com/TakWolf/ark-pixel-font)、[fusion-pixel-font](https://github.com/TakWolf/fusion-pixel-font)：中日韩像素字体
