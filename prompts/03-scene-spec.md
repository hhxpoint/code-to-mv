# 提示词 03 · Scene Spec（单镜头实现规格）

> 输入：`storyboard.yaml` 中的一个 shot。
> 输出：一份能让工程师直接写 `render(t)` 的规格，而不是氛围描述。

---

Write an implementation spec for ONE shot of a pixel-art music video.

## Required output

### 1. Header

```
shot: <id>
time: <start> – <end>  (<duration> s, <beats> beats)
native: 320×180
palette: <name> (<n> colors)
fps: 24 (bodies 12, fx 24)
```

### 2. Frame composition

Describe the frame as layers, back to front:

| layer | content | palette ramp | motion | frame rate |
|---|---|---|---|---|
| L0 sky | dithered vertical ramp | sky | none | 24 |
| L1 far | mountain silhouette | ground-dark | pan 2 px/beat | 24 |
| L2 mid | subject | subject | 12 fps pose | 12 |
| L3 near | foreground grass | ground-dark | pan 6 px/beat | 24 |
| L4 light | moon glow, dust | additive | 24 | 24 |
| L5 text | lyric line | accent + paper | per word | — |

Rules:
- At least 3 depth layers.
- Every layer declares its dither pattern (none / Bayer4 / Bayer8 / blue noise).
- Light layer is additive and may exceed the palette.

### 3. `render(t)` pseudocode

```js
function render(t) {
  const beat = beatAt(t);            // from audio.json, no global BPM assumption
  const local = t - start;
  clear(frame, palette.sky0);

  drawSky(frame, t, { dither: 'bayer8' });
  const panX = Math.round(local / beatLen * pxPerBeat);   // integer only
  drawMountains(frame, panX, { layer: 1 });
  drawSubject(frame, poseAt(t), { fps: 12 });             // holds on twos
  drawForeground(frame, panX * 2);
  addLight(frame, moonGlow(t));
  drawLyric(frame, lyricWordAt(t));
  composite(frame);
}
```

Constraints:
- `Math.round` on every position that depends on time.
- `poseAt(t)` returns the pose at `floor(t * 12) / 12`.
- No `Math.random()`; use `rng(seed + index)`.
- No state carried between frames, except particle systems with fixed step + seed.

### 4. Timing map

| t (s) | event | type | frame |
|---|---|---|---|
| 0.000 | shot in | cut | 0 |
| 0.469 | first downbeat | impact freeze 2f | 11 |
| 1.406 | lyric word 1 | text in | 34 |

### 5. Acceptance checks

- [ ] Single frame at 25% still reads
- [ ] Palette ≤ declared color count (+ light buffer)
- [ ] All positions integer
- [ ] Body animation holds on 12fps steps
- [ ] Cut within 1 frame of target beat
- [ ] Lyric word appears within 80ms of its timestamp
- [ ] Loop seam (if loop) is pixel-identical

### 6. Cost estimate

Estimate per-frame ms at 320×180, and total minutes for the shot. Flag if > 2× the shot's real-time duration.

## Forbidden

- Gradients, anti-aliasing, sub-pixel motion
- Rotated sprites at arbitrary angles
- More than 2 FX
- Text not from the declared pixel font at its native size
- Any description that cannot be coded as a function of `t`
