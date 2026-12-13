# 02 · 流水线与数据契约

## 总览

```
source/audio.wav
   │
   ├─[1] normalize  ──────────────► 48kHz / stereo / -14 LUFS
   │
   ├─[2] analyze ─────────────────► analysis/audio.json
   │        beats, downbeats, onsets, sections, loudness, stems
   │
   ├─[3] lyrics ──────────────────► analysis/lyrics.json
   │        lines[].words[] 逐词时间戳
   │
   ├─[4] storyboard ──────────────► storyboard.yaml
   │        镜头时间码吸附节拍网格
   │
   ├─[5] styleframes ─────────────► out/contact/*.png
   │        每镜头 1–3 张静帧
   │
   ├─[6] 30s proof ───────────────► out/proof.mp4
   │        门禁：评审通过才继续
   │
   ├─[7] full render ─────────────► out/frames/*.png
   │
   └─[8] mux + QA ────────────────► out/<song>_1080p.mp4
```

## [1] 归一化

```bash
ffmpeg -i input.mp3 -ar 48000 -ac 2 -af loudnorm=I=-14:TP=-1:LRA=11 \
  source/audio.wav
```

- 统一 48kHz：避免重采样相位差导致卡点漂移
- `-14 LUFS`：流媒体通用响度
- 保留 `source/original.*` 不动，所有处理基于 `audio.wav`

## [2] `analysis/audio.json`

```json
{
  "version": 1,
  "source": "source/audio.wav",
  "duration": 214.37,
  "sample_rate": 48000,
  "tempo": {
    "bpm": 128.0,
    "confidence": 0.93,
    "source": "beat_this/final0"
  },
  "beats": [0.469, 0.938, 1.406],
  "downbeats": [0.469, 2.344, 4.219],
  "onsets": {
    "drums": [0.48, 0.95, 1.42],
    "vocals": [12.03, 12.41]
  },
  "sections": [
    { "start": 0.0, "end": 12.4, "label": "intro", "energy": 0.18 },
    { "start": 12.4, "end": 40.1, "label": "verse", "energy": 0.46 },
    { "start": 40.1, "end": 68.7, "label": "chorus", "energy": 0.82 }
  ],
  "loudness": {
    "integrated_lufs": -14.0,
    "short_term": [{ "t": 0.0, "lufs": -20.1 }]
  },
  "stems": {
    "vocals": "analysis/stems/htdemucs_ft/audio/vocals.wav",
    "drums": "analysis/stems/htdemucs_ft/audio/drums.wav",
    "bass": "analysis/stems/htdemucs_ft/audio/bass.wav",
    "other": "analysis/stems/htdemucs_ft/audio/other.wav"
  }
}
```

约定：

- 所有时间单位是**秒**，3 位小数
- `beats` 单调递增，允许变速（不要假设全局 BPM 恒定）
- `sections` 覆盖全曲，首尾相接，无空洞
- `onsets` 可以是扁平数组（合并所有声部），也可以是按声部分组的对象；引擎两种都要接受
- `loudness` 至少提供 `integrated_lufs` 或 10Hz 的 `curve`；`beats.py` 输出后者
- `stems` 路径相对于项目根目录

## [3] `analysis/lyrics.json`

```json
{
  "version": 1,
  "language": "zh",
  "source": "user-provided lyrics + whisperx large-v3",
  "lines": [
    {
      "index": 0,
      "start": 12.41,
      "end": 16.02,
      "text": "夜空中最亮的星",
      "words": [
        { "start": 12.41, "end": 12.73, "text": "夜" },
        { "start": 12.73, "end": 13.02, "text": "空" }
      ]
    }
  ]
}
```

要求：

- `words` 按时间排序、互不重叠
- 行级 `start/end` 必须包住其 words
- 对不上歌词的行（间奏、和声）用 `text: ""` 占位
- 中文按**字**或**词**切分均可，但同一作品内保持一致

## [4] `storyboard.yaml`

```yaml
version: 1
song: example
fps: 24
resolution: [320, 180]      # 原生；导出时整数放大
palette: night-16
font: ark-pixel-12

shots:
  - id: intro-01
    start: 0.000
    end: 4.219              # 吸附到 downbeat
    scene: starfield
    palette: night-16
    motif: [moon, stars]
    camera: { move: none, zoom: 1 }
    fx: [twinkle, vignette]
    text: null

  - id: verse-01
    start: 12.406
    end: 20.156
    scene: walking
    camera: { move: pan-right, px_per_beat: 8 }
    fx: [dust, light-rays]
    text:
      style: karaoke
      lines: auto            # 从 lyrics.json 取
      position: bottom
```

规则：

- `start/end` 必须落在 `beats` 或 `downbeats` 上，容差 ≤ 1 帧
- 一个镜头只讲一个视觉想法
- 镜头时长：intro/outro 可长（4–8 拍），副歌碎切（1–2 拍）
- `scene` 必须对应一个已实现的 `render(t)` 模块，不允许空头承诺

## [5]–[6] 样片门禁

30 秒 proof 必须覆盖：

- 至少一个主歌 + 一个副歌
- 至少一次转场
- 至少一行同步歌词
- 最亮的镜头和最暗的镜头

评审表见 `docs/06-qa.md`，**低于 80 分不进入全片**。

## [7] 渲染

### HyperFrames

```bash
npx hyperframes render \
  --composition index.html \
  --fps 24 --width 320 --height 180 \
  --scale 6 \
  --out ../out/frames
```

（以实际 CLI 参数为准；核心是低分辨率渲染 + 整数 scale。）

### Remotion

```bash
npx remotion render PixelMV out/video.mp4 \
  --fps=24 --width=320 --height=180 --scale=6 \
  --concurrency=4
```

### Canvas2D + Playwright + ffmpeg（本仓库 scene-core）

```bash
node pipeline/scene-core/render.mjs \
  --project projects/example \
  --fps 24 --duration 214.37 \
  --width 320 --height 180 --scale 6
```

### 编码参数

```bash
ffmpeg -framerate 24 -i frames/%05d.png \
  -i source/audio.wav \
  -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p \
  -c:a aac -b:a 320k -shortest \
  -movflags +faststart \
  out/example_1080p.mp4
```

- 像素画用 `crf 14–16`，太高会吃掉抖动纹理
- `-pix_fmt yuv420p` 保证兼容性
- 4K 用 `scale 12`（320×180 → 3840×2160），不是后期放大

## [8] 恢复与并行

因为 `frame = f(t)`：

- 渲染中断可以从任意帧号续跑
- 多进程按帧号分片，无需通信
- 任何一帧都可以单独重渲做 A/B

建议输出 `frames/%05d.png` 而不是直接出视频，方便质检和重编码。

## 换引擎不改数据

`audio.json`、`lyrics.json`、`storyboard.yaml` 是引擎无关的。换 HyperFrames / Remotion / Canvas 时：

1. 保留 `analysis/` 与 `storyboard.yaml`
2. 只替换 `render(t)` 的实现层
3. 用同一批接触表做回归对比

这是本仓库最重要的架构决定。
