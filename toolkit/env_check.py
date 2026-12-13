#!/usr/bin/env python3
"""Check the toolchain for code-to-mv. ASCII output only (Windows GBK-safe).

Exit code 0 when required tools are present; 1 otherwise.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import subprocess
import sys


def first_line(text: str) -> str:
    for line in text.splitlines():
        line = line.strip()
        if line:
            return line
    return ""


def probe(name: str, args: tuple[str, ...] = ("--version",)) -> tuple[str | None, str]:
    exe = shutil.which(name)
    if not exe:
        return None, ""
    try:
        proc = subprocess.run(
            [exe, *args], capture_output=True, text=True, timeout=15
        )
        return exe, first_line(proc.stdout or proc.stderr)
    except Exception:
        return exe, ""


def major_version(version_text: str) -> int:
    for token in version_text.replace("v", " ").split():
        head = token.split(".")[0]
        if head.isdigit():
            return int(head)
    return 0


def find_browser() -> str | None:
    for name in ("chrome", "google-chrome", "msedge", "chromium"):
        exe = shutil.which(name)
        if exe:
            return exe
    roots = [
        os.environ.get("PROGRAMFILES", r"C:\Program Files"),
        os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"),
        os.environ.get("LOCALAPPDATA", ""),
    ]
    candidates = [
        r"Google\Chrome\Application\chrome.exe",
        r"Microsoft\Edge\Application\msedge.exe",
    ]
    for root in roots:
        if not root:
            continue
        for rel in candidates:
            path = os.path.join(root, rel)
            if os.path.isfile(path):
                return path
    return None


def module_found(name: str) -> bool:
    try:
        return importlib.util.find_spec(name) is not None
    except Exception:
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Check code-to-mv dependencies")
    parser.add_argument("--json", action="store_true", help="print JSON instead of a table")
    parser.add_argument(
        "--strict",
        action="store_true",
        help="treat missing recommended tools (node/ffmpeg) as failures",
    )
    args = parser.parse_args()

    rows: list[dict] = []

    def add(name, level, ok, detail, hint=""):
        rows.append(
            {
                "name": name,
                "level": level,
                "status": "ok" if ok else "missing",
                "detail": detail,
                "hint": hint,
            }
        )

    py_ok = sys.version_info >= (3, 10)
    add("python", "required", py_ok, sys.version.split()[0], "install Python >= 3.10")

    git_exe, git_ver = probe("git")
    add("git", "required", bool(git_exe), git_ver or git_exe or "", "winget install Git.Git")

    node_exe, node_ver = probe("node")
    node_major = major_version(node_ver) if node_exe else 0
    add(
        "node",
        "recommended",
        node_major >= 18,
        node_ver or "",
        "winget install OpenJS.NodeJS.LTS (>=18)",
    )

    npm_exe, npm_ver = probe("npm")
    add("npm", "recommended", bool(npm_exe), npm_ver or "", "ships with Node.js")

    ffmpeg_exe, ffmpeg_ver = probe("ffmpeg", ("-version",))
    add(
        "ffmpeg",
        "recommended",
        bool(ffmpeg_exe),
        ffmpeg_ver or "",
        "winget install Gyan.FFmpeg (needs libx264)",
    )

    ffprobe_exe, ffprobe_ver = probe("ffprobe", ("-version",))
    add("ffprobe", "recommended", bool(ffprobe_exe), ffprobe_ver or "", "comes with ffmpeg")

    browser = find_browser()
    add(
        "browser",
        "recommended",
        bool(browser),
        browser or "",
        "Chrome/Edge, or `npx playwright install chromium`",
    )

    modules = [
        ("numpy", "recommended", "pip install numpy"),
        ("soundfile", "optional", "pip install soundfile"),
        ("beat_this", "optional", "pip install beat-this"),
        ("demucs", "optional", "pip install demucs"),
        ("whisperx", "optional", "pip install whisperx"),
        ("torch", "optional", "pip install torch (CUDA build for speed)"),
    ]
    for mod, level, hint in modules:
        add(mod, level, module_found(mod), "importable" if module_found(mod) else "", hint)

    required_missing = [r for r in rows if r["level"] == "required" and r["status"] == "missing"]
    recommended_missing = [
        r for r in rows if r["level"] == "recommended" and r["status"] == "missing"
    ]

    if args.json:
        print(
            json.dumps(
                {
                    "python": sys.version.split()[0],
                    "platform": sys.platform,
                    "rows": rows,
                    "required_missing": [r["name"] for r in required_missing],
                    "recommended_missing": [r["name"] for r in recommended_missing],
                },
                indent=2,
            )
        )
    else:
        label = {"required": "REQ ", "recommended": "REC ", "optional": "OPT "}
        print("code-to-mv environment check")
        print("-" * 62)
        for r in rows:
            mark = "OK  " if r["status"] == "ok" else "MISS"
            print(f"[{mark}] {label[r['level']]}{r['name']:<14} {r['detail'][:34]}")
        print("-" * 62)
        if required_missing:
            print("Required missing:")
            for r in required_missing:
                print(f"  - {r['name']}: {r['hint']}")
        if recommended_missing:
            print("Recommended missing (rendering/encoding):")
            for r in recommended_missing:
                print(f"  - {r['name']}: {r['hint']}")
        if not required_missing and not recommended_missing:
            print("All core tools present.")
        print("Optional analysis tools are only needed for production-grade beat/lyrics.")

    if required_missing:
        return 1
    if args.strict and recommended_missing:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
