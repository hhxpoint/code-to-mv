#!/usr/bin/env python3
"""Zero-dependency smoke render: 320x180 pixel frames -> PNG contact sheet.

Verifies that the repo can render at all using only the Python standard library.
It is intentionally a separate implementation from pipeline/scene-core/scene.js:
if both look right, the environment and the drawing rules are sound.

Usage:
    python pipeline/smoke/render_smoke.py               # 30 frames, 12s span
    python pipeline/smoke/render_smoke.py --frames 48 --step 0.25
"""

from __future__ import annotations

import argparse
import math
import random
import struct
import sys
import time
import zlib
from array import array
from pathlib import Path

W, H = 320, 180
BEAT = 0.6

SKY = ["#0b1026", "#131a3a", "#1c2854", "#2a3a6e", "#3d528f", "#5a72b0", "#8a9ccb"]
GROUND = ["#0a0f1e", "#101a30", "#16223f", "#1d2c4d"]
LIGHT = ["#f2e9c9", "#ffe9a3", "#c9d8ff"]
ACCENT = ["#ff6b9d", "#ffb86b"]

BAYER8 = (
    (0, 32, 8, 40, 2, 34, 10, 42),
    (48, 16, 56, 24, 50, 18, 58, 26),
    (12, 44, 4, 36, 14, 46, 6, 38),
    (60, 28, 52, 20, 62, 30, 54, 22),
    (3, 35, 11, 43, 1, 33, 9, 41),
    (51, 19, 59, 27, 49, 17, 57, 25),
    (15, 47, 7, 39, 13, 45, 5, 37),
    (63, 31, 55, 23, 61, 29, 53, 21),
)


def rgb(hex_color: str) -> tuple[int, int, int]:
    return (
        int(hex_color[1:3], 16),
        int(hex_color[3:5], 16),
        int(hex_color[5:7], 16),
    )


SKY_RGB = [rgb(c) for c in SKY]
GROUND_RGB = [rgb(c) for c in GROUND]
LIGHT_RGB = [rgb(c) for c in LIGHT]
ACCENT_RGB = [rgb(c) for c in ACCENT]

FONT = {
    "C": (".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."),
    "O": (".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."),
    "D": ("####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."),
    "E": ("#####", "#....", "#....", "####.", "#....", "#....", "#####"),
    "T": ("#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."),
    "M": ("#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"),
    "V": ("#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."),
    " ": (".....", ".....", ".....", ".....", ".....", ".....", "....."),
}

FAR = (118, 11, 0.021, 0.6)
NEAR = (139, 8, 0.017, 2.4)
FORE = (163, 5, 0.013, 4.1)


def build_sky_cache() -> bytearray:
    cache = bytearray(W * H * 3)
    for y in range(H):
        f = (y / (H - 1)) ** 1.3 * (len(SKY_RGB) - 1)
        base = min(len(SKY_RGB) - 2, int(f))
        frac = f - base
        row = BAYER8[y & 7]
        for x in range(W):
            c = SKY_RGB[base + 1] if frac > row[x & 7] / 64 else SKY_RGB[base]
            i = (y * W + x) * 3
            cache[i] = c[0]
            cache[i + 1] = c[1]
            cache[i + 2] = c[2]
    return cache


SKY_CACHE = build_sky_cache()


def make_stars(seed: int) -> list[tuple[int, int, float, float]]:
    rnd = random.Random(seed)
    stars = []
    for _ in range(84):
        stars.append(
            (
                int(rnd.random() * W),
                4 + int(rnd.random() * 92),
                0.25 + rnd.random() * 0.75,
                rnd.random() * math.tau,
            )
        )
    return stars


def make_dust(seed: int) -> list[tuple[int, int, float, float, float]]:
    rnd = random.Random(seed)
    dust = []
    for _ in range(20):
        dust.append(
            (
                int(rnd.random() * W),
                60 + int(rnd.random() * 110),
                5 + rnd.random() * 9,
                rnd.random() * math.tau,
                0.15 + rnd.random() * 0.35,
            )
        )
    return dust


STARS = make_stars(20031214)
DUST = make_dust(20031214)


def put(buf: bytearray, x: int, y: int, c: tuple[int, int, int]) -> None:
    if 0 <= x < W and 0 <= y < H:
        i = (y * W + x) * 3
        buf[i] = c[0]
        buf[i + 1] = c[1]
        buf[i + 2] = c[2]


def add_light(buf: array, x: int, y: int, r: float, g: float, b: float) -> None:
    if 0 <= x < W and 0 <= y < H:
        i = (y * W + x) * 3
        buf[i] += r
        buf[i + 1] += g
        buf[i + 2] += b


def ridge_top(x: int, cfg: tuple[float, float, float, float], pan: float) -> int:
    base, amp, freq, phase = cfg
    u = (x + pan) * freq
    h = (
        math.sin(u + phase) * 0.62
        + math.sin(u * 2.17 + phase * 1.71) * 0.27
        + math.sin(u * 0.41 + 1.3) * 0.11
    )
    return int(round(base - amp * h))


def draw_ridge(
    buf: bytearray,
    cfg: tuple[float, float, float, float],
    pan: int,
    col: tuple[int, int, int],
    shake: int,
) -> None:
    for x in range(W):
        top = max(0, min(H, ridge_top(x, cfg, pan) + shake))
        for y in range(top, H):
            i = (y * W + x) * 3
            buf[i] = col[0]
            buf[i + 1] = col[1]
            buf[i + 2] = col[2]


def draw_text(
    buf: bytearray,
    text: str,
    x0: int,
    y0: int,
    scale: int,
    col: tuple[int, int, int],
    shadow: tuple[int, int, int] | None = None,
) -> None:
    if shadow:
        draw_text(buf, text, x0 + scale, y0 + scale, scale, shadow, None)
    cx = x0
    for ch in text:
        glyph = FONT.get(ch, FONT[" "])
        for row in range(7):
            for col_i in range(5):
                if glyph[row][col_i] != "#":
                    continue
                for sy in range(scale):
                    for sx in range(scale):
                        put(buf, cx + col_i * scale + sx, y0 + row * scale + sy, col)
        cx += 6 * scale


def render(t: float) -> tuple[bytearray, array]:
    color = bytearray(SKY_CACHE)
    light = array("f", bytes(4 * W * H * 3))

    beat_index = int(t // BEAT)
    shake = 1 if (beat_index % 4 == 0 and t % BEAT < 3 / 24) else 0
    pan_far = beat_index * 2
    pan_near = beat_index * 4
    pan_fore = beat_index * 6
    pulse = 1 - (t % BEAT) / BEAT

    # stars
    for sx, sy, b, phase in STARS:
        tw = 0.5 + 0.5 * math.sin(t * 2.3 + phase)
        v = b * (0.35 + 0.65 * tw)
        add_light(light, sx, sy, v * 0.5, v * 0.55, v * 0.7)

    # moon
    cx, cy, r = 252, 42, 13
    craters = ((-4, -3, 2), (3, 2, 2), (-1, 5, 1))
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            c = LIGHT_RGB[0]
            for cdx, cdy, cr in craters:
                ex, ey = dx - cdx, dy - cdy
                if ex * ex + ey * ey <= cr * cr:
                    c = LIGHT_RGB[2]
            put(color, cx + dx, cy + dy, c)

    radius = 46
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            d2 = dx * dx + dy * dy
            if d2 > radius * radius or d2 <= r * r:
                continue
            k = 1 - math.sqrt(d2) / radius
            g = k * k * (0.38 + 0.18 * pulse)
            add_light(light, cx + dx, cy + dy, g * 0.7, g * 0.64, g * 0.4)

    draw_ridge(color, FAR, pan_far, GROUND_RGB[3], shake)

    # figure on the far ridge, 12 fps hold
    fx = 88
    feet = ridge_top(fx, FAR, pan_far) + shake - 1
    step = int(t * 12) % 4
    bob = 1 if step % 2 == 1 else 0
    body = GROUND_RGB[0]
    for yy in range(3):
        for xx in range(3):
            put(color, fx + 1 + xx, feet - 13 - bob + yy, body)
    for yy in range(6):
        for xx in range(4):
            put(color, fx + xx, feet - 10 - bob + yy, body)
    l1 = 0 if step < 2 else 1
    for yy in range(3):
        put(color, fx + l1, feet - 4 + yy, body)
        put(color, fx + 3 - l1, feet - 4 + yy, body)
    flutter = step % 2
    sy0 = feet - 10 - bob
    for i in range(5 + flutter * 2):
        put(color, fx - 1 - i, sy0 + (flutter if i > 3 else 0), ACCENT_RGB[0] if i < 4 else ACCENT_RGB[1])

    draw_ridge(color, NEAR, pan_near, GROUND_RGB[2], shake)
    draw_ridge(color, FORE, pan_fore, GROUND_RGB[1], shake)

    # foreground tufts
    rnd = random.Random(77)
    for _ in range(90):
        gx = int(rnd.random() * W)
        hgt = 1 + int(rnd.random() * 2)
        top = ridge_top(gx, FORE, pan_fore) + shake
        for k in range(hgt):
            put(color, gx, top - 1 - k, GROUND_RGB[0])

    # dust
    for dx0, dy0, speed, phase, b in DUST:
        y = int(((dy0 - t * speed) % H + H) % H)
        x = int(round(dx0 + math.sin(t * 0.6 + phase) * 3))
        bb = b * (0.6 + 0.4 * math.sin(t * 1.7 + phase))
        add_light(light, x, y, bb * 0.55, bb * 0.5, bb * 0.35)

    title = "CODE TO MV"
    draw_text(
        color,
        title,
        round((W - (len(title) * 6 * 2 - 2)) / 2),
        24,
        2,
        LIGHT_RGB[0],
        GROUND_RGB[0],
    )
    return color, light


def composite(color: bytearray, light: array) -> bytearray:
    out = bytearray(W * H * 3)
    for i in range(0, W * H * 3, 3):
        for k in range(3):
            v = color[i + k] + light[i + k] * 255
            out[i + k] = 255 if v > 255 else int(v)
    return out


def write_png(path: Path, width: int, height: int, rgb_data: bytes) -> None:
    stride = width * 3
    raw = b"".join(
        b"\x00" + rgb_data[y * stride : (y + 1) * stride] for y in range(height)
    )
    compressed = zlib.compress(raw, 9)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)


def tile(frames: list[bytes], cols: int, rows: int) -> tuple[int, int, bytes]:
    width = cols * W
    height = rows * H
    canvas = bytearray(width * height * 3)
    for index, frame in enumerate(frames):
        if index >= cols * rows:
            break
        cx = (index % cols) * W
        cy = (index // cols) * H
        for y in range(H):
            src = y * W * 3
            dst = ((cy + y) * width + cx) * 3
            canvas[dst : dst + W * 3] = frame[src : src + W * 3]
    return width, height, bytes(canvas)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Zero-dependency pixel smoke render")
    parser.add_argument("--frames", type=int, default=30)
    parser.add_argument("--step", type=float, default=0.4, help="seconds between samples")
    parser.add_argument("--out", default="examples")
    parser.add_argument("--no-sheet", action="store_true")
    args = parser.parse_args(argv)

    root = Path(__file__).resolve().parents[2]
    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = root / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"smoke: {args.frames} frames at {W}x{H}, step {args.step}s")
    frames: list[bytes] = []
    times: list[float] = []
    palette_sizes: list[int] = []

    for i in range(args.frames):
        t = i * args.step
        t0 = time.perf_counter()
        color, light = render(t)
        frames.append(composite(color, light))
        times.append((time.perf_counter() - t0) * 1000)
        if i == 0:
            unique = {bytes(color[j : j + 3]) for j in range(0, len(color), 3)}
            palette_sizes.append(len(unique))

    frame_path = out_dir / "smoke-frame.png"
    write_png(frame_path, W, H, frames[len(frames) // 2])

    print(f"base palette: {palette_sizes[0]} colors (limit 16)")
    if palette_sizes[0] > 16:
        print("error: base buffer exceeded the declared palette", file=sys.stderr)
        return 1

    avg = sum(times) / len(times)
    print(f"frame time: avg {avg:.1f} ms, max {max(times):.1f} ms (pure Python)")
    print(f"frame: {frame_path}")

    if not args.no_sheet:
        cols, rows = 5, 6
        width, height, data = tile(frames, cols, rows)
        sheet_path = out_dir / "smoke-contact.png"
        write_png(sheet_path, width, height, data)
        print(f"contact: {sheet_path} ({width}x{height}, {cols}x{rows})")

    print("smoke OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
