# 生产级音频分析

> 零依赖起步用 `beats.py`（只要 WAV）。本文件是「要把 MV 做到成品」时的完整链路。

## 0. 归一化（每次必须先做）

```bash
ffmpeg -i raw.mp3 -ar 48000 -ac 2 \
  -af loudnorm=I=-14:TP=-1:LRA=11 \
  projects/<song>/source/audio.wav
```

统一 48k / 立体声 / -14 LUFS，后续所有分析都读这一个文件。

## 1. 节拍与强拍

```bash
# CLI（以 `beat_this --help` 为准，不同版本参数略有差异）
beat_this projects/<song>/source/audio.wav -o projects/<song>/analysis/song.beats
```

Python API（推荐，直接拿到数组）：

```python
from beat_this.inference import File2Beats

f2b = File2Beats(checkpoint_path="final0", device="cuda", dbn=False)
beats, downbeats = f2b("projects/<song>/source/audio.wav")
```

把结果写进 `analysis/audio.json` 的 `beats` / `downbeats`，`tempo.source` 标 `beat-this`。

> 没有 GPU：`device="cpu"`，一首歌约 1–3 分钟。
> 没有 BeatThis：`python pipeline/analyze/beats.py song.wav --json analysis/audio.json`。

## 2. 分轨

```bash
python -m demucs -n htdemucs_ft \
  -o projects/<song>/analysis/stems \
  projects/<song>/source/audio.wav
```

产物：`analysis/stems/htdemucs_ft/audio/{vocals,drums,bass,other}.wav`。

- 歌词识别只用 `vocals.wav`（鼓声会毁掉 whisper 的对齐）
- 鼓轨可用于验证 `onsets` 是否漏拍

## 3. 词级时间戳

```bash
whisperx projects/<song>/analysis/stems/htdemucs_ft/audio/vocals.wav \
  --model large-v3 --language zh \
  --output_format json \
  --output_dir projects/<song>/analysis/asr
```

然后在 `prompts/05-lyric-sync.md` 的流程里：ASR 只提供时间锚点，文字以官方歌词为准，做一次 DP/CTC 对齐与交叉检查。

## 4. 段落

有 allin1 时：

```python
import allin1
result = allin1.analyze("projects/<song>/source/audio.wav")
# result.segments: [{start, end, label}] -> analysis/audio.json:sections
```

没有时：用能量曲线 + 8 小节粒度人工切分，写进 `sections[]`，误差记在 notes 里。

## 5. 合并成 audio.json

```jsonc
{
  "version": 1,
  "duration": 213.42,
  "tempo": { "bpm": 99.8, "confidence": 0.91, "source": "beat-this" },
  "beats": [0.482, 1.083, 1.684],
  "downbeats": [0.482, 2.886],
  "onsets": [0.512, 1.101],
  "sections": [{ "start": 0.0, "end": 24.1, "label": "intro" }],
  "loudness": { "hop": 0.01, "unit": "db_rms", "curve": [] },
  "stems": { "vocals": "analysis/stems/htdemucs_ft/audio/vocals.wav" }
}
```

## 6. 失败排查

| 症状 | 原因 | 处理 |
|---|---|---|
| bpm 是真实值的 2 倍 | 半拍误判 | 把 `bpm` 除以 2，人耳确认 |
| beats 整体偏移 | 相位错 | 用第一句人声起点对齐，整体平移 |
| 副歌处 beats 抖动 | 变速/自由演唱 | 分段落各自拟合，不要用单一 bpm 外推 |
| whisper 时间戳整体提前 | 前奏无人声 | 用 forced alignment，不做全局偏移 |
| 中文识别乱码 | 未分轨或语言错 | 先 Demucs，再 `--language zh` |
