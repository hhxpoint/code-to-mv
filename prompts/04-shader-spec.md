# 提示词 04 · Shader Spec（CRT / 后处理着色器）

> 输入：`TREATMENT.md` 的 Texture 段、`storyboard.yaml` 的全局参数。
> 输出：一个能贴进 Canvas2D / WebGL / ffmpeg 的后处理规格。后处理永远在**输出分辨率**做，不在 320×180 做。

---

Write a post-processing (CRT / VHS / film-grain) pass spec for a pixel-art music video.

## Non-negotiables

1. **Order**: pixel render at native res → integer nearest-neighbor upscale → post-process at output res → encode.
2. Post effects must be **time-parameterized and deterministic** (`f(t)`), seeded noise only.
3. Every effect declares a **kill switch**: one boolean that sets intensity to 0, so the clean pixel version is always one flag away.
4. Post must never introduce colors that break the limited palette in the *base* layer — it may only add light/scanline darkening.
5. Budget: the post pass adds ≤ 30% to total render time at 1080p on the reference machine.

## Required output

### 1. Header

```
pass: crt|crt-curved|vhs|grain|none
apply_at: 1080p (1920×1080) | 4K
source: 320×180 upscaled ×6 nearest
seed: <int>
```

### 2. Parameter table

| param | value | range | notes |
|---|---|---|---|
| scanline_period | 4 px | 2–4 | one dark line every N output px |
| scanline_depth | 0.35 | 0–1 | darkness of scanline |
| aperture_mask | rgb triad, 1 px | on/off | per-pixel phosphor triad, only at 4K |
| barrel | 0.03 | 0–0.08 | radial distortion; 0 for flat CRT |
| chromatic | 1.5 px | 0–2 | R/B offset horizontally |
| vignette | 0.15 | 0–0.25 | corner darkening |
| grain | 0.03 | 0–0.06 | per-frame seeded noise |
| flicker | 0.02 | 0–0.05 | 1-frame luminance jitter, 24fps |
| bloom_threshold | 0.7 | 0.5–0.9 | only light-buffer pixels above this |
| bloom_radius | 6 px | 2–12 | at output res |

### 3. Pseudocode

```js
function post(srcRGBA, t, P) {
  // src is already upscaled to output res, nearest
  let px = src;

  if (P.chromatic > 0) px = shiftChannelsRGB(px, Math.round(P.chromatic), 0);
  if (P.barrel > 0)    px = barrelDistort(px, P.barrel);        // bilinear ok here only
  px = scanlines(px, P.scanline_period, P.scanline_depth, t);   // integer row patterns
  if (P.aperture_mask) px = apertureMask(px);

  const light = extractLightBuffer(src);                        // pass 1 output
  const bloom = blurGaussian(light, P.bloom_radius);
  px = screenBlend(px, bloom, P.bloom_threshold);

  px = addSeedNoise(px, P.grain, rng(seed + frameIndex(t)));
  px = vignette(px, P.vignette);
  px = flicker(px, t, P.flicker);       // sin at 12Hz, snapped to 24fps frames
  return px;
}
```

### 4. Per-act intensity map

| act | crt | grain | chromatic | note |
|---|---|---|---|---|
| 1 intro | 0.5 | 0.02 | 1 | clean, spare |
| 3 chorus | 0.8 | 0.04 | 1.5 | peaks, "on fire" |
| 5 outro | 0.3 | 0.03 | 0.5 | decaying signal |

Interpolate linearly between act values over the section-change window (4–8 beats). Never pop CRT intensity on a single frame — except one deliberate 1-frame glitch on the loudest hit if the treatment allows it.

### 5. Performance

- Canvas2D: do scanlines/aperture with pre-baked row pattern textures, not per-pixel loops.
- WebGL: full-screen quad, one fragment shader, 3–5 texture taps. Target < 4 ms/frame at 1080p.
- ffmpeg-only fallback (no shader): chain `eq`, `noise`, `vignette`, `rgbashift` — declare it is a degraded approximate.

### 6. Acceptance checks

- [ ] With all intensities at 0, output == nearest-neighbor upscale, bit-identical
- [ ] Grain re-renders identically for the same `t`
- [ ] No effect reads outside the frame (no transparent edges from barrel)
- [ ] Base palette colors still recognizable after post (sample 5 pixels, ΔE small)
- [ ] Post time measured and logged

## Forbidden

- Motion blur baked into post (do it per-layer, tile-based, only if specified in the shot)
- Any "film look" LUT that shifts the palette hue without declaring it
- Temporal effects that depend on the previous frame's output (breaks seek/parallel)
- Running the shader at 320×180 (it is a display effect, not a pixel effect)
