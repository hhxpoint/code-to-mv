#!/usr/bin/env python3
"""Zero-dependency beat estimator for WAV files (stdlib only).

Output matches the `analysis/audio.json` contract in docs/02-pipeline.md.
This is a fallback for machines without BeatThis/Demucs; production analysis
should use BeatThis for downbeats and Demucs+WhisperX for lyrics.

Usage:
    python pipeline/analyze/beats.py song.wav --json projects/x/analysis/audio.json

Supports 8-bit and 16-bit PCM WAV. 24/32-bit must be converted first:
    ffmpeg -i in.wav -c:a pcm_s16le -ar 48000 out.wav
"""

from __future__ import annotations

import argparse
import array
import json
import math
import os
import sys
import wave

EPS = 1e-9


def read_wav(path: str) -> tuple[array.array, int, int, float, int, float]:
    with wave.open(path, "rb") as wf:
        channels = wf.getnchannels()
        width = wf.getsampwidth()
        rate = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)
    if width == 2:
        samples = array.array("h")
        samples.frombytes(raw)
        if sys.byteorder == "big":
            samples.byteswap()
        full_scale = 32768.0
        offset = 0
    elif width == 1:
        samples = array.array("B")
        samples.frombytes(raw)
        full_scale = 128.0
        offset = 128
    else:
        raise SystemExit(
            f"unsupported sample width {width * 8}-bit; convert with: "
            f"ffmpeg -i \"{path}\" -c:a pcm_s16le -ar 48000 out.wav"
        )
    duration = nframes / float(rate)
    return samples, channels, rate, duration, offset, full_scale


def energy_envelope(
    samples: array.array,
    channels: int,
    rate: int,
    offset: int,
    full_scale: float,
    hop: float,
) -> list[float]:
    hop_frames = max(1, int(round(rate * hop)))
    step = hop_frames * channels
    total = len(samples)
    env_db: list[float] = []
    for start in range(0, total, step):
        block = samples[start : start + step]
        if not block:
            break
        if offset:
            acc = 0.0
            for v in block:
                v -= offset
                acc += v * v
        else:
            acc = 0.0
            for v in block:
                acc += v * v
        mean_square = acc / len(block) / (full_scale * full_scale)
        env_db.append(10.0 * math.log10(mean_square + 1e-12))
    return env_db


def percentile(sorted_values: list[float], q: float) -> float:
    if not sorted_values:
        return 0.0
    idx = min(len(sorted_values) - 1, max(0, int(round(q * (len(sorted_values) - 1)))))
    return sorted_values[idx]


def normalize(env_db: list[float]) -> list[float]:
    ordered = sorted(env_db)
    lo = percentile(ordered, 0.10)
    hi = percentile(ordered, 0.95)
    span = max(hi - lo, 1e-6)
    return [min(1.0, max(0.0, (v - lo) / span)) for v in env_db]


def onset_strength(env: list[float]) -> list[float]:
    raw = [0.0] * len(env)
    for i in range(1, len(env)):
        raw[i] = max(0.0, env[i] - env[i - 1])
    # 3-tap smoothing keeps peaks but tames jitter
    smooth = [0.0] * len(raw)
    for i in range(len(raw)):
        a = raw[i - 1] if i > 0 else 0.0
        b = raw[i]
        c = raw[i + 1] if i + 1 < len(raw) else 0.0
        smooth[i] = (a + 2.0 * b + c) / 4.0
    return smooth


def autocorrelation(onset: list[float], lag_min: int, lag_max: int) -> list[float]:
    n = len(onset)
    mean = sum(onset) / max(1, n)
    centered = [v - mean for v in onset]
    ac = [0.0] * (lag_max + 1)
    for lag in range(lag_min, lag_max + 1):
        total = 0.0
        for i in range(n - lag):
            total += centered[i] * centered[i + lag]
        ac[lag] = total / max(1, n - lag)
    return ac


def pick_lag(ac: list[float], lag_min: int, lag_max: int, hop: float) -> tuple[int, float]:
    best_lag, best_score = lag_min, -1e18
    for lag in range(lag_min, lag_max + 1):
        if ac[lag] <= 0:
            continue
        bpm = 60.0 / (lag * hop)
        # log-gaussian prior around 120 bpm: avoids half/double-time flips
        prior = math.exp(-0.5 * (math.log2(bpm / 120.0) / 0.55) ** 2)
        score = ac[lag] * prior
        if score > best_score:
            best_lag, best_score = lag, score
    return best_lag, best_score


def refine_lag(ac: list[float], lag: int) -> float:
    if lag <= 1 or lag + 1 >= len(ac):
        return float(lag)
    a, b, c = ac[lag - 1], ac[lag], ac[lag + 1]
    denom = a - 2.0 * b + c
    if abs(denom) < EPS:
        return float(lag)
    return lag + 0.5 * (a - c) / denom


def beat_times(
    onset: list[float], period_hops: float, hop: float, duration: float
) -> list[float]:
    n = len(onset)
    lag = max(1, int(round(period_hops)))
    best_offset, best_sum = 0, -1.0
    for offset in range(lag):
        total = 0.0
        for i in range(offset, n, lag):
            total += onset[i]
        if total > best_sum:
            best_offset, best_sum = offset, total

    beats: list[float] = []
    k = 0
    while True:
        predicted = (best_offset + k * period_hops) * hop
        if predicted > duration:
            break
        # snap to the strongest onset within +-40 ms
        radius = max(1, int(round(0.04 / hop)))
        center = int(round(predicted / hop))
        lo = max(0, center - radius)
        hi = min(n - 1, center + radius)
        local = max(range(lo, hi + 1), key=lambda i: onset[i]) if hi >= lo else center
        t = round(local * hop, 3)
        if not beats or t > beats[-1] + 0.05:
            beats.append(t)
        k += 1
    return beats


def choose_downbeats(beats: list[float], onset: list[float], hop: float) -> list[float]:
    if len(beats) < 4:
        return beats[:1]
    best_phase, best_score = 0, -1.0
    for phase in range(4):
        score = 0.0
        for t in beats[phase::4]:
            i = min(len(onset) - 1, max(0, int(round(t / hop))))
            score += onset[i]
        if score > best_score:
            best_phase, best_score = phase, score
    return beats[best_phase::4]


def pick_onsets(onset: list[float], hop: float) -> list[float]:
    n = len(onset)
    if n == 0:
        return []
    mean = sum(onset) / n
    var = sum((v - mean) ** 2 for v in onset) / n
    threshold = max(0.12, mean + 0.6 * math.sqrt(var))
    events: list[float] = []
    last = -1.0
    for i in range(1, n - 1):
        if onset[i] >= threshold and onset[i] >= onset[i - 1] and onset[i] >= onset[i + 1]:
            t = round(i * hop, 3)
            if t - last >= 0.08:
                events.append(t)
                last = t
    return events[:400]


def estimate(path: str, hop: float = 0.01, bpm_min: float = 60.0, bpm_max: float = 200.0) -> dict:
    samples, channels, rate, duration, offset, full_scale = read_wav(path)
    env_db = energy_envelope(samples, channels, rate, offset, full_scale, hop)
    env = normalize(env_db)
    onset = onset_strength(env)

    lag_min = max(2, int(round(60.0 / bpm_max / hop)))
    lag_max = max(lag_min + 2, int(round(60.0 / bpm_min / hop)))
    ac = autocorrelation(onset, lag_min, lag_max)
    best_lag, best_score = pick_lag(ac, lag_min, lag_max, hop)
    period_hops = refine_lag(ac, best_lag)
    bpm = round(60.0 / (period_hops * hop), 2)

    positive = [v for v in ac[lag_min : lag_max + 1] if v > 0]
    baseline = sum(positive) / max(1, len(positive))
    confidence = round(min(1.0, max(0.0, (best_score / (baseline + EPS)) / 4.0)), 3)

    beats = beat_times(onset, period_hops, hop, duration)
    downbeats = choose_downbeats(beats, onset, hop)

    return {
        "version": 1,
        "source": os.path.basename(path),
        "generated_by": "pipeline/analyze/beats.py",
        "duration": round(duration, 3),
        "sample_rate": rate,
        "tempo": {
            "bpm": bpm,
            "confidence": confidence,
            "source": "energy-autocorrelation",
        },
        "beats": beats,
        "downbeats": downbeats,
        "onsets": pick_onsets(onset, hop),
        "sections": [],
        "loudness": {
            "hop": hop,
            "unit": "db_rms",
            "curve": [round(v, 1) for v in env_db],
        },
        "stems": {},
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Zero-dependency WAV beat estimator")
    parser.add_argument("wav", help="path to a 8/16-bit PCM wav")
    parser.add_argument("--json", dest="json_out", help="write result JSON here")
    parser.add_argument("--hop", type=float, default=0.01, help="analysis hop seconds")
    parser.add_argument("--bpm-min", type=float, default=60.0)
    parser.add_argument("--bpm-max", type=float, default=200.0)
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args(argv)

    if not os.path.isfile(args.wav):
        print(f"error: not found: {args.wav}", file=sys.stderr)
        return 2

    result = estimate(args.wav, args.hop, args.bpm_min, args.bpm_max)

    if args.json_out:
        parent = os.path.dirname(os.path.abspath(args.json_out))
        os.makedirs(parent, exist_ok=True)
        with open(args.json_out, "w", encoding="utf-8") as fh:
            json.dump(result, fh, ensure_ascii=False, indent=2)

    if not args.quiet:
        tempo = result["tempo"]
        print(f"file: {result['source']}")
        print(f"duration: {result['duration']}s  sample_rate: {result['sample_rate']}")
        print(f"bpm: {tempo['bpm']}  confidence: {tempo['confidence']}")
        print(f"beats: {len(result['beats'])}  downbeats: {len(result['downbeats'])}")
        if args.json_out:
            print(f"wrote: {args.json_out}")
        if tempo["confidence"] < 0.35:
            print("warning: low confidence; verify by tapping or use BeatThis.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
