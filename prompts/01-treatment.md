# 提示词 01 · Treatment（风格圣经）

> 输入：`audio.json`、`lyrics.json`、`brief.yaml`、3 个候选概念中已选定的 1 个。
> 输出：`TREATMENT.md`，供后续分镜与场景实现引用。

---

Write a production treatment for a pixel-art music video. It must be specific enough that another engineer can implement it without asking you questions.

## Required sections

### 1. Logline
One sentence. Subject + want + obstacle + visual hook. No genre adjectives.

### 2. Structure map
Map the song's sections to a 5-act visual structure. For each act:

| act | time range | song section | energy | visual event | palette |
|---|---|---|---|---|---|

Rules:
- Act boundaries land on section boundaries or downbeats.
- The hook (highest energy chorus) must contain the video's single most memorable image.
- Intro and outro should rhyme visually (same motif, changed state).

### 3. Visual language
- **World**: where are we? One location, or one rule that generates locations.
- **Palette**: 3–5 ramps with hex values and roles (sky / ground / light / accent). State which ramp dominates each act.
- **Typography**: font family, native size (8/10/12/16 px), case, outline, karaoke behavior.
- **Motif**: one shape or object that recurs in every act, transformed.
- **Texture**: dither pattern (Bayer 4×4 / 8×8 / blue noise), grain amount, CRT intensity (0–100%).

### 3.5 Hook mechanic (pixel-game framing)

If the concept frames the song as a game (see `docs/08-style-notes.md` §3), answer both, or drop the framing:
- **Rule**: what single game rule embodies the song's core tension? (one sentence)
- **Reveal**: which game mechanic (counter, settlement screen, score, locked stat) reveals the twist at the end? It must land on the final chorus or outro, not mid-verse.

### 4. Camera grammar
Define only 3–4 moves and use them consistently:

| move | native px/beat | when | example |
|---|---|---|---|
| locked | 0 | intro, title cards | — |
| pan | 8 | verse, travel | — |
| push (resolution step) | 1×→2× | chorus lift | redraw, not scale |
| shake | ±2 px, 4 frames | impacts | — |

No other camera moves allowed unless justified in one sentence.

### 5. Sound → image mapping
Explicit rules, not vibes:

| audio feature | visual response | intensity |
|---|---|---|
| downbeat | cut or impact freeze | 2–4 frames |
| snare/hat onset | 1px shake or particle burst | 1 frame |
| bass onset | ground pulse / hue shift | 2–3 frames |
| vocal onset | lyric word appears | per word |
| section change | palette lerp + transition | 4–8 beats |
| silence/break | hold, reduce palette to 4 colors | — |

### 6. FX budget
List at most 6 effects. For each: where it appears, palette, frame rate, cost estimate (cheap/medium/expensive). If more than 6, cut.

### 7. Color script
One row per act: background, midground, subject, light, accent. This is the single most useful table for consistency.

### 8. Risks
- Hardest shot and why
- Most expensive shot (render time estimate)
- Most likely style drift (e.g., "chorus may become too detailed")
- Fallback plan for each

### 9. 30-second proof plan
Which 30 seconds, which 6–8 shots, what the proof must demonstrate (palette, typography, one transition, one impact, one lyric line).

## Constraints

- No shot description that cannot be expressed as `render(t)`.
- No effect that requires a video generation model.
- No palette with more than 32 colors.
- No camera move outside the grammar table.

## Output format

Markdown, under 1200 words, tables over prose. End with a one-paragraph "Director's note" explaining the emotional arc in plain language.
