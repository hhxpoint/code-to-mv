# scene spec · classroom

```
shot: intro-02（黄昏教室）/ bridge-01（夜教室，长大的他）
time: 9.420 – 18.320（8.90 s）· 169.460 – 185.020（15.56 s）
native: 320×180
palette: starlit-32（32 色）
fps: 24（主体 12，fx 24）
```

## 1. Frame composition

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 wall | 上墙 + 墙裙两段竖向抖动 | dusk[5..6] / room[1..2]（夜：sky[0..2]） | none | — |
| L1 floor | 地板抖动渐变 | ground | none | — |
| L2 banner | 横幅「好好学习天天向上」 | accent[0] + light[1] | none | — |
| L3 board | 黑板 + 粉笔标题 + 粉笔星 | room[1..3] / light[0] | none | — |
| L4 windows | 两扇窗：窗外天色 + 远山剪影 + 夜星 | dusk / sky / ground | 星光闪烁 | 24 |
| L5 desks | 三排课桌（近大远小，第一排随 pan 平移） | room[3] / ground[1..3] | pan 1 px/beat（仅第一排） | 24 |
| L6 subject | 坐着的孩子背影（intro-02）/ 站着的大人（bridge-01） | sprites | 12fps 起伏 1px | 12 |
| L7 light | sunbeam / moonbeam + 浮尘 + 粉笔星光晕 | light[0..3]（加色） | 光斑落点随 lt 1 px/s 漂移；夜戏粉笔星光晕 0.75±0.25 sin 闪烁 | 24 |
| L8 text | 歌词（bridge-01） | sky[5] → light[0] | 逐字 | — |

抖动：墙、地板、光束全部 Bayer8；黑板噪点 `hash2(x>>3, y>>1, 33)` 固定。

## 2. render(t)

```js
function classroom(t, lt, shot) {
  var night = P(shot,'mode','dusk') === 'night';
  var pan = Math.round(L.beatPos(t) * P(shot,'pan',0));
  wallBand(0, 96, night ? sky2 : light0, night ? sky1 : dusk6);
  wallBand(96, 118, night ? sky1 : room2, night ? sky0 : room1);
  floor: ditherRamp(ground, 2.7 - (y-118)/62*1.3)
  banner + board + chalkText('夜空中最亮的星', 118, 34) + chalkStar(204,46,7)
  windows(2): skyRect + 山脊剪影 + (night) 6 颗闪烁星
  desks(3 rows): rect; 第一排 x += pan
  if (kid) backFigure(150, 124, { size:'S', rim: light1 });     // 16px 背影，下沿 139 < 桌面 140
  if (night) { sunbeam(278,52,150 - round(lt),178,26, light3, 0.26, 0.8);
               addLightDisc(204,46,24, light1, 0.45*glow*(0.75+0.25*sin(t*3.1)));
               if (adult) figure(252, 156, { size:'S', adult:true, look:-1, rim: light3, rimDir:-1 }); }
  else       { sunbeam(44,52,200 + round(lt),178,30, light1, 0.62, 0.95); }
  dust(t, { gain: night ? 0.5 : 0.9 });
}
```

## 3. Timing map

| shot | lt (s) | event |
|---|---|---|
| intro-02 | 0.000 | cut in：黄昏教室，孩子坐在第二排 |
| intro-02 | 0–8.90 | 阳光落点从 x=200 漂到 209（下午在走） |
| intro-02 | 8.900 | cut → verse1-01 |
| bridge-01 | 0.000 | cut in：夜教室，粉笔星光晕亮起 |
| bridge-01 | 0–15.56 | 大人站在右侧（x=252），面朝黑板；歌词逐行；月光落点从 x=150 漂到 134 |
| bridge-01 | 15.560 | cut → final-01 |

## 4. Acceptance checks

- [x] 25% 可读（横幅 / 黑板 / 窗 / 课桌四层分明）
- [x] off-palette = 0（base 22–23 色）
- [x] 整数坐标；人物 12fps
- [x] 孩子的背影下沿 139，不压课桌（桌面 140）
- [x] 夜戏 rim 在屏幕右侧（光从右上方的月光来），`look:-1` + `rimDir:-1`
- [x] 歌词与人物不重叠（人物脚底 156，歌词 y=158 起）
- [x] 两个长镜头都有持续运动：光斑 1 px/s 漂移 + 浮尘 + 夜戏星光晕闪烁（最长真静止 1 帧）

## 5. Cost

15.9 ms/帧；两镜共 24.46 s = 587 帧，约 10 s 纯渲染。
