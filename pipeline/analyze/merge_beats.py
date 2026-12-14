#!/usr/bin/env python3
"""Merge BeatThis output into an existing analysis/audio.json.

`pipeline/analyze/beats.py` gives loudness + onsets with a rigid beat grid.
When BeatThis is available, run it first and dump its output:

    python - <<'PY'
    from beat_this.inference import File2Beats
    import json
    f2b = File2Beats(checkpoint_path="final0", device="cpu", dbn=False)
    beats, downbeats = f2b("projects/<song>/source/audio.wav")
    json.dump({"beats": [round(float(b), 3) for b in beats],
               "downbeats": [round(float(b), 3) for b in downbeats]},
              open("projects/<song>/analysis/song.beats.json", "w"))
    PY

then:

    python pipeline/analyze/merge_beats.py projects/<song> [--sections analysis/sections.json]

Keeps the loudness curve and onsets from beats.py, replaces beats/downbeats/tempo.
"""
from __future__ import annotations

import argparse
import json
import statistics
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    ap.add_argument("--sections", default=None, help="JSON file with a sections array")
    args = ap.parse_args()

    proj = Path(args.project).resolve()
    audio_path = proj / "analysis" / "audio.json"
    beats_path = proj / "analysis" / "song.beats.json"

    audio = json.loads(audio_path.read_text(encoding="utf-8"))
    bt = json.loads(beats_path.read_text(encoding="utf-8"))

    beats = [round(float(b), 3) for b in bt["beats"]]
    downbeats = [round(float(b), 3) for b in bt["downbeats"]]
    if beats != sorted(beats):
        raise SystemExit("beats are not monotonic")
    if downbeats != sorted(downbeats):
        raise SystemExit("downbeats are not monotonic")

    iv = [b - a for a, b in zip(beats, beats[1:])]
    bpm = 60.0 / statistics.median(iv)

    audio["beats"] = beats
    audio["downbeats"] = downbeats
    audio["tempo"] = {
        "bpm": round(bpm, 2),
        "confidence": 0.9,
        "source": "beat-this/final0",
    }
    audio["generated_by"] = "pipeline/analyze/beats.py + pipeline/analyze/merge_beats.py"

    if args.sections:
        sections = json.loads(Path(args.sections).read_text(encoding="utf-8"))
        audio["sections"] = sections["sections"] if isinstance(sections, dict) else sections

    audio_path.write_text(json.dumps(audio, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"merged: {len(beats)} beats, {len(downbeats)} downbeats, "
        f"bpm {bpm:.2f}, sections {len(audio.get('sections', []))}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
