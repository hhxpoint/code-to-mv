# 字体预设

> 规则比字体更重要：**只在原生字号渲染，关闭抗锯齿/平滑，禁止缩放字体**。
> 所有字体文件不入库（体积 + 许可证），只记录版本与来源。

## 中文（CJK）

| 字体 | 原生字号 | 风格 | 许可证 | 来源 |
|---|---|---|---|---|
| ark-pixel-font | 10 / 12 / 16 px | 干净、覆盖全，默认首选 | OFL-1.1 | https://github.com/TakWolf/ark-pixel-font |
| fusion-pixel-font | 8 / 10 / 12 px | 现代、字重多 | OFL-1.1 | https://github.com/TakWolf/fusion-pixel-font |
| zpix | 12 px | 经典 12px 简繁 | OFL-1.1 | https://github.com/SolidZORO/zpix-pixel-font |
| galmuri | 9 / 11 / 14 px | 韩式像素，含拉丁 | OFL-1.1 | https://github.com/quiple/galmuri |

- 歌词正文：`ark-pixel-12`（320×180 下最稳），标题可用 `ark-pixel-16`。
- 8px 中文只适合短词/UI，不适合整句歌词。
- 一行中文建议 ≤ 10 字（320 宽，12px 字号，左右各留 8px）。

## 英文 / 数字

| 字体 | 原生字号 | 用途 | 许可证 |
|---|---|---|---|
| departure-mono | 16 px（及整数倍） | 终端感、标题、字幕 | OFL-1.1 |
| Tiny5Mono | 5 px | 极小的标注/水印 | OFL-1.1 |
| ark-pixel-latin | 10/12/16 | 与中文同族，混排不违和 | OFL-1.1 |

## 渲染约束

1. Web 端：`ctx.font = '12px "ark-pixel-12"'`，`imageSmoothingEnabled = false`，字号写整数，不写 `em`/`rem`。
2. 画到 320×180 原生缓冲，不要先放大再写字。
3. 中文不要加粗（会触发合成加粗，边缘变糊）；需要强调就换更亮的调色板色或加 1px 描边。
4. 描边 1px，颜色用 `ground` 最暗色；不要用黑色阴影糊边。
5. 卡拉 OK 高亮用**块状/抖动擦除**，不用透明度渐变。
6. 行高 = 字号 × 1.25 向上取整（12px → 15px）。
7. 安全区：距边缘 ≥ 8px；避开主体脸部/画面焦点。
8. 发布前在 25% 缩放下看一眼：读不清就减字、加大字号、加深底色。

## 许可证

OFL 字体可随作品分发（保留版权声明），但**不要**把字体文件提交到本仓库；在 `CREDITS.md` 写明字体名、版本、来源与 OFL。
