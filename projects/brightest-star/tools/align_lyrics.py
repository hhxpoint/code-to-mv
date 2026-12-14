#!/usr/bin/env python3
"""把官方歌词对齐到 ASR 的逐字时间，输出 analysis/lyrics.json。

用法:
  python projects/brightest-star/tools/align_lyrics.py projects/brightest-star \
      --asr out/asr_small.json

步骤:
  1. ASR 的词拆成单字（多字词按均分时间），去标点空格。
  2. 官方歌词去空格后与 ASR 字做 Needleman-Wunsch 全局对齐，代价用无声调拼音
     （同音错字、繁简差异都能匹配上）；语气词（哦/噢/啊）跳过代价更低。
  3. 没匹配上的字在相邻已匹配字之间插值（每字最多 0.4s），紧跟在长音后面的
     未匹配字直接分掉那个长音。
  4. whisper 会把停顿算进停顿后第一个词（起点偏早 0.3~1.5s）。对行首可疑字和
     前面有 ≥0.3s 空隙的字，用音频 200~4000Hz 能量包络找"前导安静段"，把起点
     挪到安静段结束处。
  5. 约束：行内单调、每字 0.08~0.9s。

歌词文本只在本机（analysis/lyrics.txt 与 lyrics.json 都在 .gitignore 里）。
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

import numpy as np
from pypinyin import Style, lazy_pinyin, pinyin

SKIP = re.compile(r"[\s，。！？、,.!?~…—·“”\"'()（）\-]")
ADLIB = set("哦噢啊呀嗯呃唉喔唔哎偶")
BAND = (200.0, 4000.0)
HOP = 0.01
WIN = 0.04
MISMATCH = -0.8  # 硬凑（拼音对不上）——比留空便宜，避免整段错位
GAP_A = -1.2  # 官方字没有对应 ASR 字
GAP_B = -1.0  # ASR 多出来的字
GAP_ADLIB = -0.4  # ASR 多出来的语气词
MIN_DUR = 0.08
MAX_DUR = 0.9
HEAD_MIN = 0.2  # 行首字至少给这么长（ASR 偶尔把行首字压成 0 秒）
FILL_MAX = 0.4  # 插值时每字最多这么长
LEAD_CONSONANT = 0.13  # 能量起音点比字的起点晚这么多（辅音）


def is_skip(ch: str) -> bool:
    return bool(SKIP.match(ch))


def feats(ch: str) -> tuple[str, str, str]:
    py = lazy_pinyin(ch)[0]
    ini = pinyin(ch, style=Style.INITIALS, strict=False)[0][0]
    fin = pinyin(ch, style=Style.FINALS, strict=False)[0][0]
    return py, ini, fin


def score(a: tuple[str, str, str], b: tuple[str, str, str]) -> float:
    if a[0] == b[0]:
        return 3.0
    if a[2] and a[2] == b[2]:
        return 1.5
    if a[1] and a[1] == b[1]:
        return 0.8
    return MISMATCH


def band_envelope(wav: Path) -> tuple[np.ndarray, float]:
    import soundfile as sf

    x, sr = sf.read(str(wav), dtype="float32")
    if x.ndim > 1:
        x = x.mean(axis=1)
    hop = int(HOP * sr)
    win = int(WIN * sr)
    w = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    mask = (freqs >= BAND[0]) & (freqs <= BAND[1])
    n = (len(x) - win) // hop + 1
    out = np.empty(n, dtype=np.float32)
    chunk = 2048
    for i0 in range(0, n, chunk):
        i1 = min(n, i0 + chunk)
        idx = np.arange(i0, i1)[:, None] * hop + np.arange(win)[None, :]
        seg = x[idx] * w
        sp = np.abs(np.fft.rfft(seg, axis=1))
        out[i0:i1] = 20.0 * np.log10(sp[:, mask].mean(axis=1) + 1e-9)
    return out, HOP


def load_asr(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    chars: list[dict] = []
    for seg in data["segments"]:
        for wi, word in enumerate(seg.get("words", [])):
            txt = "".join(c for c in word["word"] if not is_skip(c))
            if not txt:
                continue
            dur = (word["end"] - word["start"]) / len(txt)
            for k, ch in enumerate(txt):
                chars.append(
                    {
                        "ch": ch,
                        "start": word["start"] + dur * k,
                        "end": word["start"] + dur * (k + 1),
                        "seg_first": wi == 0,
                        "adlib": ch in ADLIB,
                        "f": feats(ch),
                    }
                )
    return chars


def load_official(path: Path) -> list[str]:
    lines = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        s = raw.strip()
        if s and not s.startswith("#"):
            lines.append(s)
    return lines


def nw_align(
    A: list[tuple[str, str, str]],
    B: list[dict],
    line_of: list[int] | None = None,
    line_med: list[float] | None = None,
) -> tuple[list[int], list[bool]]:
    """返回 (A 每个字对应的 B 下标, 是否为"硬凑"的低分匹配)。

    line_med 给定时加一个时间邻近项：同一行的时间中位数附近 ±2s 加 0.6，
    8s 以外减 0.6。用来在"隔了一个间奏"的两种等价对齐里挑时间上合理的那一种。
    """
    m, n = len(A), len(B)
    gap_b = [GAP_ADLIB if c["adlib"] else GAP_B for c in B]
    # 官方字留空时，紧挨着的 ASR 字如果是长音，就让空落在它后面（长音能吞掉多出来的字）
    gap_a = [GAP_A] + [
        GAP_A + (0.3 if (B[j - 1]["end"] - B[j - 1]["start"]) > 0.8 else 0.0) for j in range(1, n + 1)
    ]
    S = np.zeros((m + 1, n + 1), dtype=np.float64)
    D = np.zeros((m + 1, n + 1), dtype=np.uint8)  # 0=diag 1=up 2=left
    for i in range(1, m + 1):
        S[i, 0] = S[i - 1, 0] + GAP_A
        D[i, 0] = 1
    for j in range(1, n + 1):
        S[0, j] = S[0, j - 1] + gap_b[j - 1]
        D[0, j] = 2
    for i in range(1, m + 1):
        ai = A[i - 1]
        med = line_med[line_of[i - 1]] if line_med is not None else None
        for j in range(1, n + 1):
            sc = score(ai, B[j - 1]["f"])
            if med is not None:
                gap_t = abs(B[j - 1]["start"] - med)
                sc += 0.6 if gap_t <= 2.0 else (-0.6 if gap_t >= 8.0 else 0.6 - 1.2 * (gap_t - 2.0) / 6.0)
            d = S[i - 1, j - 1] + sc
            u = S[i - 1, j] + gap_a[j]
            l = S[i, j - 1] + gap_b[j - 1]
            if d >= u and d >= l:
                S[i, j], D[i, j] = d, 0
            elif u >= l:
                S[i, j], D[i, j] = u, 1
            else:
                S[i, j], D[i, j] = l, 2
    out = [-1] * m
    forced = [False] * m
    i, j = m, n
    while i > 0 or j > 0:
        d = D[i, j]
        if d == 0:
            out[i - 1] = j - 1
            forced[i - 1] = score(A[i - 1], B[j - 1]["f"]) <= 0
            i -= 1
            j -= 1
        elif d == 1:
            i -= 1
        else:
            j -= 1
    return out, forced


def fill_gaps(times: list[list[float] | None]) -> list[bool]:
    """把 None 的字在前后已知时间之间均分；返回哪些字是插值出来的。"""
    n = len(times)
    filled = [t is None for t in times]
    i = 0
    while i < n:
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < n and times[j] is None:
            j += 1
        lo = times[i - 1][1] if i > 0 else 0.0
        hi = times[j][0] if j < n else lo + FILL_MAX * (j - i)
        span = max(0.0, hi - lo)
        if span > 1.0 * (j - i):
            span = FILL_MAX * (j - i)
        step = max(MIN_DUR, span / (j - i))
        for k in range(i, j):
            times[k] = [lo + step * (k - i), lo + step * (k - i + 1)]
        i = j
    return filled


def strongest_onset(env: np.ndarray, hop: float, t0: float, t1: float) -> float | None:
    """在 [t0, t1] 里找最陡的起音点（前面 80ms 的最低点到当前电平的涨幅 ≥5dB）。

    只有当前面的平均电平比起音点低 4.5dB 以上才认——长音里的起伏不算。
    """
    i0 = max(8, int((t0 + 0.2) / hop))
    i1 = min(len(env), int((t1 - 0.12) / hop))
    best = None
    for i in range(i0, i1):
        rise = float(env[i] - env[i - 8 : i].min())
        if rise >= 5.0 and (best is None or rise > best[0]):
            best = (rise, i)
    if best is None:
        return None
    i = best[1]
    pre = env[max(0, int(t0 / hop)) : i]
    if len(pre) and float(pre.mean()) > float(env[i]) - 4.5:
        return None
    return i * hop


def leading_quiet_start(env: np.ndarray, hop: float, t0: float, t1: float, k: int) -> float | None:
    """在 [t0, t1] 里找前导安静段；够长就返回安静段结束处（字的真正起点）。"""
    i0 = max(0, int(round(t0 / hop)))
    i1 = min(len(env), max(i0 + 2, int(round(t1 / hop))))
    seg = env[i0:i1]
    if len(seg) < 4:
        return None
    peak = float(seg.max())
    thr = peak - 4.0
    j = 0
    while j < len(seg) and seg[j] < thr:
        j += 1
    quiet = j * hop
    if quiet < 0.25:
        return None
    if float(seg[:j].mean()) > peak - 6.0:
        return None
    start = t0 + quiet - LEAD_CONSONANT
    latest = t1 - MIN_DUR * 1.5 * k
    if start > latest:
        start = latest
    if start < t0 + 0.1:
        return None
    return start


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    ap.add_argument("--asr", default="out/asr_small.json")
    ap.add_argument("--wav", default=None)
    ap.add_argument("--dry", action="store_true", help="只打印报告，不写 lyrics.json")
    args = ap.parse_args()

    proj = Path(args.project).resolve()
    official = load_official(proj / "analysis" / "lyrics.txt")
    asr = load_asr(Path(args.asr))
    wav = Path(args.wav) if args.wav else proj / "source" / "audio.wav"
    env, hop = band_envelope(wav)

    flat = [(li, ci, ch) for li, line in enumerate(official) for ci, ch in enumerate(line) if not is_skip(ch)]
    A = [feats(ch) for _, _, ch in flat]
    line_of = [li for li, _, _ in flat]
    match, forced = nw_align(A, asr)
    # 第二遍：按每行的时间中位数加邻近项，纠正"跨间奏"的等价错位
    med: list[float] = []
    for li in range(len(official)):
        ts = [asr[match[i]]["start"] for i in range(len(flat)) if line_of[i] == li and match[i] >= 0]
        med.append(float(np.median(ts)) if ts else float("nan"))
    if all(not np.isnan(v) for v in med):
        match2, forced2 = nw_align(A, asr, line_of, med)
        match, forced = match2, forced2

    times: list[list[float] | None] = []
    for idx in range(len(flat)):
        j = match[idx]
        times.append([asr[j]["start"], asr[j]["end"]] if j >= 0 else None)
    filled = fill_gaps(times)

    notes: list[list[str]] = [[] for _ in official]
    for li, line in enumerate(official):
        idxs = [i for i, (l, _, _) in enumerate(flat) if l == li]
        if not idxs:
            continue

        # 1) 行首可疑段：whisper 把停顿算进了第一个词
        dur = [times[i][1] - times[i][0] for i in idxs]
        seg_first = [asr[match[i]]["seg_first"] if match[i] >= 0 else False for i in idxs]
        suspect = [seg_first[0] or dur[0] > 0.5]
        for k in range(1, len(idxs)):
            # 同一个 ASR 首词里的字都算可疑（whisper 的 padding 是按词给的）
            suspect.append(seg_first[k] or (suspect[k - 1] and dur[k] > 0.6))
        run = 0
        while run < len(idxs) and suspect[run]:
            run += 1
        if run > 0:
            t0 = times[idxs[0]][0]
            t1 = times[idxs[run - 1]][1]
            if t1 - t0 >= 0.5:
                new = leading_quiet_start(env, hop, t0, t1, run)
                if new is None:
                    on = strongest_onset(env, hop, t0, t1)
                    if on is not None:
                        new = min(on - LEAD_CONSONANT, t1 - MIN_DUR * 1.5 * run)
                if new is not None:
                    step = max((t1 - new) / run, 0.26)
                    if run == 1:
                        step = min(step, 0.7)
                    for k in range(run):
                        times[idxs[k]] = [new + step * k, new + step * (k + 1)]
                    notes[li].append(f"head {t0:.2f}->{new:.2f}")

        # 2) 前面有空隙的字：停顿被算进了它自己的时长
        for k in range(1, len(idxs)):
            i = idxs[k]
            s, e = times[i]
            prev_end = times[idxs[k - 1]][1]
            if s - prev_end >= 0.3 and e - s >= 0.5:
                new = leading_quiet_start(env, hop, s, e, 1)
                if new is None:
                    on = strongest_onset(env, hop, s, e)
                    if on is not None:
                        new = min(on - LEAD_CONSONANT, e - MIN_DUR * 1.5)
                if new is not None:
                    times[i] = [new, min(e, new + 0.7)]
                    notes[li].append(f"gap@{flat[i][2]} {s:.2f}->{new:.2f}")

        # 3) 长音后面跟着插值字：把长音分给它们
        for k in range(len(idxs) - 1):
            i = idxs[k]
            s, e = times[i]
            if e - s <= 0.8 or not filled[idxs[k + 1]]:
                continue
            c = 0
            while k + 1 + c < len(idxs) and filled[idxs[k + 1 + c]]:
                c += 1
            step = (e - s) / (1 + c)
            for q in range(1 + c):
                times[idxs[k + q]] = [s + step * q, s + step * (q + 1)]
            notes[li].append(f"split {flat[i][2]}x{1 + c}")

        # 4) 行内单调 + 时长约束
        prev_end = None
        for k, i in enumerate(idxs):
            s, e = times[i]
            if prev_end is None:
                if e - s < HEAD_MIN:
                    s = e - HEAD_MIN
            else:
                if s < prev_end:
                    s = prev_end
                if e - s < MIN_DUR:
                    s = max(prev_end, e - MIN_DUR)
                if e - s > MAX_DUR:
                    s = e - MAX_DUR
                if s < prev_end:
                    s = prev_end
                    e = max(e, s + MIN_DUR)
            times[i] = [s, e]
            prev_end = e

    lines_out = []
    for li, line in enumerate(official):
        idxs = [i for i, (l, _, _) in enumerate(flat) if l == li]
        if not idxs:
            continue
        by_ci = {flat[i][1]: times[i] for i in idxs}
        words = []
        last = times[idxs[0]][0]
        for ci, ch in enumerate(line):
            if is_skip(ch):
                words.append({"text": ch, "start": round(last, 3), "end": round(last, 3)})
            else:
                s, e = by_ci[ci]
                words.append({"text": ch, "start": round(s, 3), "end": round(e, 3)})
                last = e
        lines_out.append(
            {
                "text": line,
                "start": round(times[idxs[0]][0], 3),
                "end": round(times[idxs[-1]][1], 3),
                "words": words,
            }
        )

    for li, line in enumerate(official):
        idxs = [i for i, (l, _, _) in enumerate(flat) if l == li]
        if not idxs:
            continue
        tag = "".join(f"  [{n}]" for n in notes[li])
        cells = []
        for i in idxs:
            j = match[i]
            src = asr[j]["ch"] if j >= 0 else "·"
            mark = "~" if (j < 0 or forced[i]) else ""
            cells.append(f"{flat[i][2]}{mark}{src}{times[i][0]:.2f}")
        print(f"{li + 1:2d} {lines_out[li]['start']:7.2f}-{lines_out[li]['end']:7.2f} {line}{tag}")
        print("     " + " ".join(cells))

    if not args.dry:
        out = proj / "analysis" / "lyrics.json"
        out.write_text(
            json.dumps({"lines": lines_out}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
        )
        print(f"wrote {out} ({len(lines_out)} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
