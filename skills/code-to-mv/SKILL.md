---
name: code-to-mv
description: Entry point for the code-to-mv repository. Use when a song should become a code-rendered music video, when navigating this repo's pipeline/docs/prompts, or when choosing between engine routes. Routes pixel-art work to the pixel-mv skill.
---

# code-to-mv — umbrella skill

This repository turns one licensed song into a deterministic music video rendered from code. Pixel art is the default and primary style; the pipeline is engine-agnostic.

## Route selection

| situation | route | start here |
|---|---|---|
| pixel MV (default) | Canvas2D scene + Playwright + ffmpeg | `skills/pixel-mv/SKILL.md` |
| HTML/CSS motion, seekable timeline | HyperFrames | `docs/05-rendering-engines.md` |
| React component model | Remotion | `docs/05-rendering-engines.md` |
| TS generator scenes | Revideo | `docs/05-rendering-engines.md` |
| no audio analysis deps yet | pure-Python beat fallback | `pipeline/analyze/beats.py` |

## Reading order for a fresh session

1. `AGENTS.md` — five iron rules
2. `docs/00-manifesto.md` → `docs/02-pipeline.md` — contracts and gates
3. `docs/04-pixel-craft.md` — the craft constraints (pixel route)
4. `prompts/00-director-pixel-mv.md` — director system prompt
5. `skills/pixel-mv/SKILL.md` — executable procedure

## Hard boundaries

- Audio and lyrics are never committed. `projects/<song>/source/` is read-only; outputs go to `out/`.
- Only process files the user owns or has licensed. No streaming-platform downloads.
- Code is MIT; fonts, palettes, and tools retain their own licenses (see `docs/07-publishing-legal.md`).

## Quick sanity

```bash
python toolkit/env_check.py
python pipeline/smoke/render_smoke.py
```

If both pass, the environment can render and the repo is intact.
