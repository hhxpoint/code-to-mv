# 03 · 音频分析与卡点

目标：把一首歌变成三样东西——**节拍网格**、**歌词时间戳**、**段落结构**。画面的一切时间决策都从这里来。

## 1. 节拍：BeatThis（首选）

[CPJKU/beat_this](https://github.com/CPJKU/beat_this)，ISMIR 2024，MIT，无需 DBN 后处理。

```bash
pip install beat-this
beat_this source/audio.wav -o analysis/song.beats
```

```python
from beat_this.inference import File2Beats
f2b = File2Beats(checkpoint_path="final0", device="cuda", dbn=False)
beats, downbeats = f2b("source/audio.wav")
```

- 模型 `final0` 约 78MB，自动下载
- 有 GPU 用 `--float16`，CPU 也能跑（慢）
- 变速歌：直接使用输出的 beats 列表，**不要**拟合单一 BPM

### 兜底：纯 Python（本仓库 `pipeline/analyze/beats.py`）

没有 torch 时，用能量包络自相关估计 BPM 和相位：

```bash
python pipeline/analyze/beats.py source/audio.wav --json analysis/audio.json
```

精度不如 BeatThis，但零依赖、可离线、足以先跑通流程。

## 2. 分轨：Demucs

```bash
python -m demucs -n htdemucs_ft -o analysis/stems source/audio.wav
```

输出 `vocals / drums / bass / other` 四轨。用途：

| 轨道 | 驱动什么 |
|---|---|
| drums | 冲击、震动、爆炸、镜头切换 |
| bass | 低频脉冲、地面起伏、色相偏移 |
| vocals | 歌词出现时机、口型/波形、聚光灯 |
| other | 环境、和声、次要粒子 |

需要更干净的人声（卡拉 OK 场景）时，再用 `audio-separator` 的 MDX 模型二次处理。

## 3. 歌词：两遍对齐

### 3.1 有官方歌词文本（推荐）

1. 把歌词存为 `source/lyrics.txt`，一行一句
2. 用 WhisperX 得到逐词时间戳（作为「锚点」）
3. 用动态规划（Needleman–Wunsch）把官方文本对齐到 ASR 词序列
4. 对缺失/增删的词做线性插值

```bash
whisperx source/audio.wav \
  --model large-v3 --language zh \
  --align_model WAV2VEC2_ASR_LARGE_LV60K_960H \
  --output_format json --output_dir analysis/asr
```

中文注意：

- `--language zh` 必须显式指定，否则可能识别成粤语/日语
- 先用 `initial_prompt` 提供歌名、专有名词
- 歌词有重复句时，DP 需要允许「跳过」和「重复」，否则会整体错位
- 说唱/快节奏：优先信 ASR 时间，文本以官方为准

### 3.2 没有歌词文本

直接使用 WhisperX 输出，人工校对 10–20 个关键句。**不要**相信 100% 自动结果，尤其是副歌重复段。

### 3.3 强制对齐（备选）

有文本、要极高精度时，用 CTC 强制对齐（torchaudio MMS aligner / stable-ts）：

```python
import torch, torchaudio
bundle = torchaudio.pipelines.MMS_FA
model = bundle.get_model()
# 对每行歌词做 token-level forced alignment
```

PDoomVideo 的做法是 **CTC 对齐 + Whisper 交叉校验**，两者不一致的句子人工复核。

## 4. 段落结构

优先级：

1. `all-in-one`（allin1）结构分析：直接给 intro/verse/chorus/bridge/outro
2. 自相似矩阵 + 能量聚类（librosa）
3. 兜底：按 8 小节切块，用短时响度聚类成 3–4 类，人工命名

输出必须覆盖全曲、首尾相接。段落边界对齐到最近的 downbeat。

## 5. 卡点数学

设相邻拍时间 `b[i]`，拍长 `P[i] = b[i+1] - b[i]`。

**吸附到网格**：

```python
def snap(t, beats, division=1, tol=0.040):
    # division=1 拍, 2 八分, 4 十六分
    grid = []
    for a, b in zip(beats, beats[1:]):
        for k in range(division):
            grid.append(a + (b - a) * k / division)
    nearest = min(grid, key=lambda g: abs(g - t))
    return nearest if abs(nearest - t) <= tol else t
```

规则：

- **镜头切换**：吸附到 downbeat（强拍），容差 1 帧
- **文字出现**：吸附到歌词词首，不强吸附节拍
- **特效触发**：吸附到 onset（鼓点/人声），比节拍更「准」
- **镜头内部运动**：用连续时间，不要逐拍跳变

**网格容差**：24fps 下 1 帧 = 41.7ms。超过 1 帧的偏移人眼可感，必须修。

## 6. 响度与动态

- 集成响度：`-14 LUFS`（YouTube/Spotify 标准）
- True Peak：≤ `-1 dBTP`
- 短时响度曲线写入 `audio.json`，可驱动画面亮度/粒子密度
- 不要在渲染后再压缩动态；先归一化，再让画面跟随

## 7. 验收

| 检查 | 通过标准 |
|---|---|
| BPM 与听感 | 手动 toe-tap 10 秒，误差 < 2% |
| 强拍位置 | 随机抽 10 个 downbeat，画面切点误差 ≤ 1 帧 |
| 歌词首字 | 与听觉起点误差 ≤ 80ms（约 2 帧） |
| 段落边界 | 与听感段落一致，无跨段硬切 |
| 全曲覆盖 | sections 无缝、无重叠、总时长误差 < 0.05s |

## 8. 文件落位

```
projects/<song>/
├── source/
│   ├── original.mp3        # 原始文件，只读
│   ├── audio.wav           # 48k / stereo / -14 LUFS
│   └── lyrics.txt          # 官方歌词（可选）
└── analysis/
    ├── audio.json
    ├── lyrics.json
    ├── song.beats
    ├── asr/                # whisperx 原始输出
    └── stems/              # 分轨（gitignore）
```
