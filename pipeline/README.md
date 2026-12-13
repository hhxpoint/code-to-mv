# pipeline

数据从音频流向成片。每个环节都只读写约定的文件，因此引擎可以替换。

```
source/audio.wav
   │  analyze
   ▼
analysis/audio.json + lyrics.json
   │  storyboard (prompts/02)
   ▼
storyboard.yaml
   │  scene specs (prompts/03)
   ▼
scene-core/*.js  ──render──▶  out/proof.mp4
   │                              │ QA (prompts/06)
   ▼                              ▼
out/<song>_1080p.mp4 ◀── encode ── out/contact.png
```

## 模块

| 目录 | 作用 | 依赖 |
|---|---|---|
| `analyze/` | 节拍/强拍/歌词/段落分析 | `beats.py` 零依赖；生产链路见 `production.md` |
| `scene-core/` | Canvas2D 原生分辨率场景 + 浏览器渲染 | Playwright + ffmpeg（预览不需要） |
| `presets/` | 调色板、字体约束 | 无 |
| `smoke/` | 零依赖冒烟，验证仓库可渲染 | 无（标准库） |

## 约定

- 一切时间单位是秒（浮点），帧号 = `round(t * fps)`。
- `audio.json` / `lyrics.json` 是唯一事实源；场景不得内置 bpm。
- 场景文件导出 `render(t)`；不读取 `Date.now()` 或上一帧。
- 渲染产物只写 `projects/<song>/out/`，源码目录只读。

## 命令

```bash
# 1. 冒烟（无依赖，几秒）
python pipeline/smoke/render_smoke.py

# 2. 节拍
python pipeline/analyze/beats.py song.wav --json projects/x/analysis/audio.json

# 3. 预览（浏览器）
#    打开 pipeline/scene-core/index.html

# 4. 逐帧渲染
node pipeline/scene-core/render.mjs --out projects/x/out/proof.mp4 --duration 30

# 5. 接触表
ffmpeg -i projects/x/out/proof.mp4 \
  -vf "select='not(mod(n,48))',scale=320:180:flags=neighbor,tile=5x6" \
  -frames:v 1 projects/x/out/contact.png
```

## 校验

- `beats.py` 输出与 `docs/02-pipeline.md` 的 schema 一致
- `scene-core` 在 `t` 相同的情况下像素 diff 必须为 0
- 任何渲染都先过 `prompts/06-qa-review.md` 的 80 分门禁
