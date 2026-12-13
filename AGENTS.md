# AGENTS.md — 给编码 Agent 的操作手册

你在一个「代码 → 像素风 MV」仓库里工作。先读这页，再动手。

## 开工前必读（按顺序）

1. `docs/00-manifesto.md` — 三条不变量
2. `docs/02-pipeline.md` — 数据契约与门禁
3. `docs/04-pixel-craft.md` — 像素风硬约束
4. `docs/06-qa.md` — 什么算「通过」
5. `skills/pixel-mv/SKILL.md` — 可执行流程

## 五条铁律

1. **`frame = f(t)`**：任何画面只能是歌曲时间的纯函数。禁止 `Math.random()`、`Date.now()`、上一帧状态（粒子模拟除外，且必须固定步长 + 固定种子）。
2. **原生分辨率作画**：默认 320×180，整数倍放大。禁止非整数缩放、禁止亚像素坐标。
3. **先样片后全片**：没有 30 秒 proof 和接触表评审，不许启动全片渲染。
4. **音频不入库**：只处理用户提供且声明有授权的文件；不下载、不抓取流媒体。
5. **不覆盖用户素材**：`projects/<song>/source/` 只读；产物写 `out/`。

## 标准命令

```bash
python toolkit/env_check.py                 # 环境
python pipeline/smoke/render_smoke.py       # 零依赖冒烟
python pipeline/analyze/beats.py song.wav --json analysis/audio.json   # 无依赖节拍

npm i                                       # playwright + npm 版 ffmpeg + mp4-muxer
node pipeline/scene-core/check.mjs          # 场景质检（确定性/调色板/耗时）

# 出片：auto 优先 ffmpeg，缺失时回退浏览器 WebCodecs
node pipeline/scene-core/render.mjs --out out/demo.mp4 --duration 12
node pipeline/scene-core/render.mjs --encoder webcodecs --out out/demo-wc.mp4 --duration 12
node pipeline/scene-core/render.mjs --audio projects/x/source/audio.wav --duration 30
```

生产级分析（需安装）：

```bash
beat_this song.wav -o analysis/song.beats
python -m demucs -n htdemucs_ft -o analysis/stems song.wav
whisperx song.wav --model large-v3 --language zh --output_format json
```

## 交付物

每个作品至少包含：

```
projects/<song>/
├── source/audio.wav
├── analysis/audio.json
├── analysis/lyrics.json
├── storyboard.yaml
├── CREDITS.md          # 歌名、作者、授权来源
└── out/<song>_1080p.mp4
```

## 评审方式

- 每 2 秒抽 1 帧拼接触表，先看静帧再看运动
- 用 `docs/06-qa.md` 的评分表，低于 80 分不进入全片
- 发现「像滤镜而不是像素画」时，回到 `docs/04-pixel-craft.md` 的 L1–L5 分级

## 禁止事项

- 不把整首歌、歌词文本提交进仓库
- 不使用未标注许可证的字体/调色板/素材
- 不在未确认授权的情况下发布到公开平台
