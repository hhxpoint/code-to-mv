#!/usr/bin/env python3
"""Self-test for the zero-dependency beat estimator.

Generates a synthetic 120 BPM click track, estimates it, and asserts the
result. Exits non-zero on failure. Used by CI.

    python pipeline/analyze/test_beats.py
"""

from __future__ import annotations

import importlib.util
import math
import struct
import sys
import tempfile
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("beats", HERE / "beats.py")
if SPEC is None or SPEC.loader is None:
    raise SystemExit("cannot load beats.py")
beats_mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(beats_mod)


def write_click_track(path: Path, bpm: float = 120.0, seconds: float = 8.0, sr: int = 22050) -> None:
    frames = bytearray()
    interval = 60.0 / bpm
    click_len = int(sr * 0.03)
    beat_times = []
    t = 0.0
    while t < seconds - 0.1:
        beat_times.append(t)
        t += interval
    click = [
        int(22000 * math.sin(2 * math.pi * 1000 * n / sr) * math.exp(-n / (sr * 0.006)))
        for n in range(click_len)
    ]
    total = int(sr * seconds)
    track = [0] * total
    for bt in beat_times:
        start = int(bt * sr)
        for i, v in enumerate(click):
            if start + i < total:
                track[start + i] += v
    for v in track:
        frames += struct.pack("<h", max(-32768, min(32767, v)))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(frames))


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "clicks.wav"
        write_click_track(wav)
        result = beats_mod.estimate(str(wav))

    bpm = result["tempo"]["bpm"]
    beats = result["beats"]
    downbeats = result["downbeats"]

    print(f"estimated bpm: {bpm} (expected 120.0)")
    print(f"beats: {len(beats)} first={beats[0] if beats else None}")
    print(f"downbeats: {len(downbeats)}")

    errors = []
    if abs(bpm - 120.0) > 1.0:
        errors.append(f"bpm {bpm} outside 120 +-1")
    if len(beats) < 12:
        errors.append(f"too few beats: {len(beats)}")
    if not beats:
        errors.append("no beats detected")
    else:
        gaps = [b - a for a, b in zip(beats, beats[1:])]
        if gaps and abs(sum(gaps) / len(gaps) - 0.5) > 0.03:
            errors.append("average beat interval is not ~0.5s")
        if beats[0] > 0.08 and beats[0] < 0.42:
            errors.append(f"first beat at {beats[0]} looks like a half-beat offset")
    if not downbeats:
        errors.append("no downbeats")

    if errors:
        for e in errors:
            print("FAIL: " + e, file=sys.stderr)
        return 1
    print("beats selftest OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
