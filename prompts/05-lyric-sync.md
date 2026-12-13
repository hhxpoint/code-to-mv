# 提示词 05 · Lyric Sync（歌词对轴与卡拉 OK）

> 输入：`audio.json`、`lyrics.json`、官方歌词原文。
> 输出：逐词时间戳、每行进入/退出时间、卡拉 OK 高亮事件。这是「文字可信」的唯一来源。

---

You are aligning lyrics to audio for a pixel music video. Text that is off by more than 80ms is a bug, not a style choice.

## Pipeline (in order, each step verifiable)

```
1. ASR anchor pass     WhisperX large-v3, word timestamps
2. Text reconcile      ASR words → official lyric lines (not the reverse)
3. Forced alignment    CTC / phoneme align official text to audio inside each line's window
4. Cross-check         |ASR word t − align word t| > 120ms → manual flag
5. Quantize            snap word onsets to nearest vocal onset if within 40ms
6. Emit                lyrics.json (line + word timestamps, confidence)
```

## Rules

- **Official text wins.** ASR is only a timing reference; never publish ASR's spelling.
- **Words are the unit.** Each word gets `{text, start, end, conf}`. Punctuation is not a word but carries its line's end time.
- **No word starts before the previous word ends** (except a deliberate overlap marker `overlap: true`).
- **Line in/out**: line appears on its first word's onset minus 0–80ms (design choice, pick one and hold it); line clears on its last word end + 0–200ms.
- **Karaoke highlight** moves per word, not per letter, unless the treatment specifies letter-level.
- **Instrumental gaps**: a line that ends before the next begins leaves a `gap: true`; the storyboard must have a deliberate non-text shot or a held word there.
- **Language**: Chinese lyrics — do not insert spaces; word segmentation follows the sung syllables (one char ≈ one syllable), merge only clear multi-char words (e.g. "星星" as one word if sung as one beat).

## Schema additions to `lyrics.json`

```json
{
  "version": 1,
  "language": "zh",
  "lines": [
    {
      "index": 0,
      "text": "夜空中最亮的星",
      "start": 12.480,
      "end": 15.020,
      "gap": false,
      "words": [
        { "text": "夜空", "start": 12.480, "end": 12.900, "conf": 0.94 },
        { "text": "中",   "start": 12.900, "end": 13.100, "conf": 0.88 },
        { "text": "最",   "start": 13.100, "end": 13.320, "conf": 0.91 },
        { "text": "亮的", "start": 13.320, "end": 13.760, "conf": 0.90 },
        { "text": "星",   "start": 13.760, "end": 15.020, "conf": 0.96 }
      ]
    }
  ]
}
```

## Timing map output

| line | first word t | ASR t | align t | Δ ms | conf | pass |
|---|---|---|---|---|---|---|

Flag any row with Δ > 120ms or conf < 0.7. Do not silently "fix" — list it.

## Typography constraints (hand-off to scene spec)

- Font: from the treatment, native px size only. Chinese needs a 12px or 16px CJK pixel font (ark-pixel / fusion-pixel).
- Karaoke fill must be a **dithered or block wipe**, not opacity fade (opacity breaks limited palette).
- Text position per line: never overlaps the subject's face/focal point.
- Safe area: keep text ≥ 8 native px from all edges; top/bottom UI zones respected.

## Acceptance checks

- [ ] Every word has start < end
- [ ] Words are monotonic within a line and across lines
- [ ] First word of a line lands within 80ms of its sung onset
- [ ] No line overlaps the next line's first word
- [ ] Karaoke highlight index advances exactly once per word, never skips
- [ ] Gaps are explicit, and the storyboard accounts for each

## Forbidden

- Machine-translating lyrics and treating the translation as the sung text
- Timing words by evenly dividing a line's duration
- Publishing ASR spelling without reconciling to official text
- Any text animation not expressible as `f(t)`
