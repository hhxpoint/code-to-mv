# Windows 环境安装（2026-12）

> 目标：`python toolkit/env_check.py` 全绿（或只差可选分析器的 GPU 依赖）。

## 0. 一次性基础

```powershell
winget install --id Python.Python.3.12 -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Git.Git -e
winget install --id Gyan.FFmpeg -e
```

装完重开终端，确认：

```bash
python --version      # >= 3.10
node --version        # >= 18
ffmpeg -version
git --version
```

> FFmpeg 必须是带 libx264 的构建（Gyan 的 full build 满足）。

## 1. Python 虚拟环境

```bash
cd <repo>
python -m venv .venv
.venv\Scripts\activate
python -m pip install -U pip
```

镜像（网络慢时）：

```bash
pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple
```

## 2. 渲染侧

```bash
npm init -y
npm i -D playwright
npx playwright install chromium
```

只做零依赖冒烟可以不装。

## 3. 分析侧（按需）

CPU 可跑（慢）：

```bash
pip install beat-this demucs whisperx soundfile
```

GPU（NVIDIA，CUDA 12.x）：

```bash
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu126
pip install beat-this demucs whisperx soundfile
```

第一次 `whisperx` 会下载 large-v3 权重（约 3 GB），模型缓存在 `~/.cache`。
国内下载 HuggingFace 走镜像：

```bash
set HF_ENDPOINT=https://hf-mirror.com
```

## 4. 字体

从 Release 下载并放到 `pipeline/presets/fonts/`（该目录默认 gitignore 大文件，记录版本号即可）：

- ark-pixel-font：12px / 16px，中文主力
- fusion-pixel-font：8px / 10px / 12px
- departure-mono：英文终端风

## 5. 网络注意

- `git push` 需要代理时：`git config --global http.proxy http://127.0.0.1:7897`（Clash 默认端口）。
- GitHub raw/release 下载易挂，优先用 `gh release download` 或镜像站。

## 6. 验证

```bash
python toolkit/env_check.py
python pipeline/smoke/render_smoke.py
```

第二条应生成 `examples/smoke-contact.png`；打开确认能看到星空、山、文字。
