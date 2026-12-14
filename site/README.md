# 展示站（GitHub Pages）

线上地址：<https://hhxpoint.github.io/code-to-mv/>

零构建静态站：纯 HTML / CSS / JS，不需要打包。推送 `site/**` 到 `main` 后由
`.github/workflows/pages.yml` 自动发布。

## 本地预览

```bash
python -m http.server 8000 -d site
# 打开 http://127.0.0.1:8000/
```

直接用 `file://` 打开也能看，但 `fetch('data/works.json')` 会被浏览器拦截，
作品列表只显示 HTML 里的静态卡片。加新作品时请用本地服务验证。

## 加一支作品

1. 成片和封面放进 `site/assets/`（例如 `song.mp4`、`song-poster.png`）。
   封面建议 1280×720 PNG，用场景静帧生成：
   ```bash
   node pipeline/scene-core/still.mjs --t 12 --scale 4 --no-title --out site/assets/song-poster.png
   ```
2. 在 `site/data/works.json` 的 `works` 数组里追加一条：
   ```json
   {
     "id": "song-slug",
     "title": "作品标题",
     "meta": "hhxpoint · 2026 · 2:48",
     "blurb": "一句话说明（可选）",
     "poster": "assets/song-poster.png",
     "video": "assets/song.mp4",
     "duration": "02:48",
     "tags": ["pixel", "320×180", "24fps"]
   }
   ```
3. 推送即可，Actions 会自动重新发布。`id` 与 HTML 里已有卡片重复时不会重复插入。

> 只放你拥有版权或已获授权的音频与成片。歌曲与歌词一律不入 git 仓库；
> 大文件（>50MB）建议先压缩到 1080p / CRF 18 左右再提交，或改用外链视频。

## 目录

```
index.html          单页结构（作品 / 工具库 / 技能 / 流程 / 标准 / 文档）
styles.css          暖色纸本主题、像素 UI、3D 舞台与动效、响应式
hero-gl.js          首屏 WebGL2 光线步进教室立体景（560×315 → 油画滤镜后期）
motion.js           动效引擎：开机、reveal、像素乱码、计数、3D 倾斜、视差、跑马灯、粉笔灰
app.js              字体加载、导航滚动态、作品弹窗、works.json 动态卡片
data/works.json     作品清单（唯一数据源）
assets/             成片、封面、字体、favicon、OG 图
```

## 首屏 3D 场景

`hero-gl.js` 在 560×315 的离屏纹理里做光线步进：教室的黑板（粉笔《春晓》）、红横幅、
绿色墙裙、洒着窗格光斑的课桌、三颗带焦散的玻璃弹珠、蜡笔、铅笔、橡皮和一张儿童蜡笔画。
贴图（黑板字、横幅、画纸）由 Canvas2D 用固定种子手绘后上传，全部随机数来自 `rng(seed)`，
画面只由 `t`、指针和滚动位置决定。光照在线性空间计算，输出前做 gamma 编码，
再经 Kuwahara 油画滤镜 + 蜡笔笔触 + 纸纹后期。

画布缓冲区与设备像素 1:1（上限 960 px 宽），因此任何宽度下像素格都均匀。

WebGL2 不可用时自动回退到 `assets/hero.png` 静态图；`prefers-reduced-motion` 下只画一帧静帧。
帧耗时持续超过 70ms 时先降帧率（24 → 12），再降油画滤镜半径。

## 主题

整站是「午后教室」暖色纸本主题：米色纸面 + 牛皮纸描边 + 蜡笔红/黄/绿/蓝点缀，
标题用楷体，正文用系统无衬线，像素字体只留给技术小标签（导航品牌、设备栏、跑马灯、开机遮罩）。
首屏的斜向光带与场景里的太阳方向一致；`#sky` 画布在暖色主题下画的是粉笔灰而不是星星。

## 动效

`motion.js` 全部是渐进增强：内容始终在 DOM 里，脚本失效时页面依然可读。
开机遮罩只在同一会话首次访问出现，`sessionStorage` 记录状态。

## 字体

`assets/ark-pixel-12.woff2` 是 [Ark Pixel 12px](https://github.com/TakWolf/ark-pixel-font)
的比例版 GB2312 子集（约 6900 字，212 KB），许可证见 `assets/ark-pixel-OFL.txt`（SIL OFL 1.1）。
JS 只在字体真正加载成功后给 `<html>` 加 `pixel-type`；加载失败自动回退系统字体，不会出现 12px 系统字。

重新子集化（需要 `fonttools`）：

```bash
pyftsubset ArkPixel12.ttf \
  --unicodes="U+0020-007E,U+00A0-00FF,U+2000-206F,U+3000-303F,U+4E00-9FFF,U+FF00-FFEF" \
  --flavor=woff2 --output-file=assets/ark-pixel-12.woff2
```

## 许可

页面代码 MIT。字体 OFL 1.1，调色板与第三方素材各自保留原许可证。
