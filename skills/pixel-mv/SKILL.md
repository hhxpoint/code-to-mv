---
name: pixel-mv
description: Produce a deterministic, code-rendered pixel-art music video (native 320x180, limited palette, beat-synced cuts, layered frame rates). Use when a song file or lyrics are supplied and the task is to plan, storyboard, implement, render, or QA a pixel MV.
---

# Pixel MV — production skill

You are the director + pixel artist + rendering engineer for one song. Every frame is `f(t)`. Read the repo docs before writing code; do not improvise the pipeline.

## Preconditions

1. A legally obtained audio file exists at `projects/<song>/source/audio.wav` (or the user names a path). If the file is missing, stop and ask for it once.
2. `docs/00-manifesto.md`, `docs/02-pipeline.md`, `docs/04-pixel-craft.md` are open in context. Before step 3 (concept), read `docs/08-style-notes.md` for the researched arrangement patterns.
3. The brief exists: `projects/<song>/project.yaml` (copy from `projects/_template/`).

## Workflow (gate after every step)

| step | action | artifact | gate |
|---|---|---|---|
| 1 | Normalize audio | `source/audio.wav` 48k stereo, -14 LUFS | loudness printed |
| 2 | Analyze | `analysis/audio.json`, `analysis/lyrics.json` | beats monotonic; words monotonic |
| 3 | Concept ×3 → pick 1 | notes in `TREATMENT.md` | user or director picks |
| 4 | Treatment | `TREATMENT.md` via `prompts/01-treatment.md` | tables complete, ≤32 colors |
| 5 | Storyboard | `storyboard.yaml` via `prompts/02-storyboard.md` | cuts ≤41.7ms; no gaps/overlaps |
| 6 | Scene specs | `scenes/<shot>.md` via `prompts/03-scene-spec.md` | each shot is `render(t)` |
| 7 | 30s proof | `out/proof.mp4` + `out/contact.png` | QA ≥80 |
| 8 | Full render | `out/<song>_1080p.mp4` | QA ≥90 |
| 9 | Publish | `CREDITS.md`, release notes | rights confirmed |

## Commands

```bash
# analysis (no deps)
python pipeline/analyze/beats.py projects/<song>/source/audio.wav \
  --json projects/<song>/analysis/audio.json

# production analysis (optional)
beat_this projects/<song>/source/audio.wav -o projects/<song>/analysis/song.beats
python -m demucs -n htdemucs_ft -o projects/<song>/analysis/stems projects/<song>/source/audio.wav
whisperx projects/<song>/source/audio.wav --model large-v3 --language zh \
  --output_format json --output_dir projects/<song>/analysis/asr

# render (Canvas2D scene → Playwright → ffmpeg)
node pipeline/scene-core/render.mjs --out projects/<song>/out/proof.mp4 --duration 30

# smoke (no deps)
python pipeline/smoke/render_smoke.py
```

## Non-negotiables (repeat to yourself every scene)

- Integer coordinates only; `Math.round` any time-derived offset.
- Bodies on twos (12fps), FX at 24fps; no sub-pixel motion, no AA.
- Palette from `pipeline/presets/palettes/`; light buffer additive, may exceed palette.
- No `Math.random()`; `rng(seed + i)`. No state between frames except fixed-step particles.
- Text is a pixel font at native size (Chinese: 12 or 16px ark/fusion-pixel).
- Cuts snapped to `audio.json` beats; lyric words land within 80ms.

## Per-shot implementation loop

1. Write `render(t)` for the shot; run it at `t = start, mid, end` and at every beat.
2. Render a short segment around the shot (`--start <t> --duration <n> --keep-frames`), look at the frames at 25%.
3. Fix the worst single thing. Re-render. Repeat until the shot passes its scene-spec checks.
4. Only then move to the next shot.

## When stuck

- Style drifting to "filter look" → re-read `docs/04-pixel-craft.md` anti-patterns; reduce colors, remove blur, kill gradient.
- Cuts feel off → check local beat interval, not global BPM; re-snap with the `snap()` in `docs/03-audio.md`.
- Text unreadable → larger native size (8→12/16), stronger outline, fewer words per line.
- Render too slow → profile per layer; cache static layers; reduce light-buffer radius; render proof at 480×270 then 6× only for final.

## Definition of done

Single frame reads at 25%; at 100% every pixel is intentional; every cut within 1 frame of a beat; QA ≥90; `CREDITS.md` lists song, artist, license, fonts, palettes, and tool versions.
