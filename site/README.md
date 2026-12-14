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
styles.css          Night-16 调色板、像素 UI、3D 舞台与动效、响应式
hero-gl.js          首屏 WebGL2 光线步进像素立体景（320×180 → 整数/锐利双线性放大）
motion.js           动效引擎：开机、reveal、像素乱码、计数、3D 倾斜、视差、跑马灯、星空
app.js              字体加载、导航滚动态、作品弹窗、works.json 动态卡片
data/works.json     作品清单（唯一数据源）
assets/             成片、封面、字体、favicon、OG 图
```

## 首屏 3D 场景

`hero-gl.js` 在 320×180 的离屏纹理里做光线步进（地形、水面反射、月亮、围巾小人），
按 Night-16 调色板 + Bayer 8×8 有序抖动量化，画面只由 `t`、指针和滚动位置决定。
画布缓冲区与设备像素 1:1，缩放由 blit 着色器的锐利双线性完成，因此任何宽度下像素格都均匀。

WebGL2 不可用时自动回退到 `assets/hero.png` 静态图；`prefers-reduced-motion` 下只画一帧静帧。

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
