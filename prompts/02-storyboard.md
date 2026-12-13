# 提示词 02 · Storyboard（卡点分镜）

> 输入：`TREATMENT.md`、`audio.json`、`lyrics.json`
> 输出：`storyboard.yaml`，可直接被 `render(t)` 引擎消费。

---

You are converting a treatment into a beat-snapped shot list. Output valid YAML only, followed by a drift table.

## Rules

1. **Cuts land on downbeats.** Tolerance: ≤ 1 frame (at 24fps, ≤ 41.7ms). If no downbeat is close, cut on the nearest beat and say so in a comment.
2. **One idea per shot.** If a shot needs "and then", split it.
3. **Shot length by energy**:
   - intro / outro: 4–8 beats per shot
   - verse: 2–4 beats
   - pre-chorus: 2 beats
   - chorus: 1–2 beats (use 1-beat cuts at the peak)
   - bridge: 4 beats, longer holds
4. **Hook = fewest, strongest images.** Do not machine-gun the chorus; 1-beat cuts only on the top 4–8 bars.
5. **Lyric shots**: a line that is being sung must either be visible or deliberately withheld. Never show the previous line during the next line's first word.
6. **Every shot must name**: scene id, palette, camera move from the treatment grammar, at most 2 FX, and its light source.
7. **No orphan shots**: every shot must belong to an act and share the act's motif.

## Schema

```yaml
version: 1
song: <slug>
fps: 24
resolution: [320, 180]
palette_set: <name>
font: <family>-<px>

shots:
  - id: <act>-<index>
    start: 0.000
    end: 4.219
    act: 1
    scene: <module-name>
    palette: <name>
    motif: [<motif>]
    camera: { move: locked|pan|push|shake, px_per_beat: 0, direction: right|left|up|down }
    fx: [<fx-id>, <fx-id>]
    light: <sun|moon|fire|neon|screen|none>
    text:
      style: none|title|karaoke|whisper
      source: auto|literal
      position: top|center|bottom
    notes: <one short sentence>
```

## Output requirements

1. Full `storyboard.yaml` covering `0.000` to `duration` with **no gaps and no overlaps**.
2. A **drift table**:

| shot | cut time | nearest downbeat | drift ms | pass |
|---|---|---|---|---|

3. A **shot count summary** per act and per 10 seconds.
4. A **risk note** for any shot whose implementation is not obvious.

## Self-check before answering

- [ ] Sum of shot durations == song duration (±0.001s)
- [ ] Every cut within 41.7ms of a beat
- [ ] No act has more shots than its energy justifies
- [ ] At least one shot holds ≥ 8 beats (room to breathe)
- [ ] The hook contains the treatment's "most memorable image"
- [ ] Every `scene` id exists in `pipeline/scene-core` or is explicitly marked `TODO`

If a check fails, fix it before outputting. Do not explain the fix unless asked.
