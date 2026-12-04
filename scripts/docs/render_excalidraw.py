#!/usr/bin/env python3
"""Render .excalidraw scenes to PNG without a browser (rsvg-convert does the rasterizing).

The agent overview diagrams in docs/architecture/excalidraw/ use clean (roughness 0) rounded
rectangles, arrows and text, which this renderer reproduces exactly. Edit a diagram at
https://excalidraw.com (Open → file), save it back, and re-run:

    python3 scripts/docs/render_excalidraw.py                 # every docs/architecture/excalidraw/*.excalidraw
    python3 scripts/docs/render_excalidraw.py a.excalidraw --out some/dir --svg

Needs `rsvg-convert` (brew install librsvg). With Pillow installed, PNGs are palette-compressed.
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
from html import escape
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DEFAULT_SRC = REPO / "docs/architecture/excalidraw"
DEFAULT_OUT = REPO / "docs/assets/diagrams"

# Excalidraw font ids → closest locally available families.
FONTS = {
    1: "Virgil, 'Comic Sans MS', 'Chalkboard SE', cursive",
    2: "Helvetica, Arial, sans-serif",
    3: "'Cascadia Code', Menlo, Consolas, monospace",
    5: "Excalifont, 'Comic Sans MS', cursive",
    6: "Nunito, Helvetica, Arial, sans-serif",
    8: "'Comic Shanns', 'Comic Sans MS', cursive",
}
PAD = 40
MAX_PNG_EDGE = 16000  # keep PNGs within what browsers and GitHub will display


def _color(value: str | None, fallback: str = "none") -> str:
    return fallback if not value or value == "transparent" else value


def _rect(e: dict) -> str:
    w, h = e["width"], e["height"]
    r = min(w, h) * 0.25 if e.get("roundness") else 0
    r = min(r, 32)  # Excalidraw's adaptive radius caps at 32px
    dash = ' stroke-dasharray="8 8"' if e.get("strokeStyle") == "dashed" else ""
    dash = ' stroke-dasharray="1.5 6" stroke-linecap="round"' if e.get("strokeStyle") == "dotted" else dash
    return (
        f'<rect x="{e["x"]}" y="{e["y"]}" width="{w}" height="{h}" rx="{r:.1f}" ry="{r:.1f}" '
        f'fill="{_color(e.get("backgroundColor"))}" stroke="{_color(e.get("strokeColor"))}" '
        f'stroke-width="{e.get("strokeWidth", 1)}"{dash} opacity="{e.get("opacity", 100) / 100}"/>'
    )


def _arrow(e: dict) -> str:
    pts = [(e["x"] + px, e["y"] + py) for px, py in e["points"]]
    stroke, sw = _color(e.get("strokeColor"), "#1e1e1e"), e.get("strokeWidth", 2)
    path = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    out = [f'<polyline points="{path}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>']

    def head(tip: tuple[float, float], prev: tuple[float, float]) -> str:
        ang = math.atan2(tip[1] - prev[1], tip[0] - prev[0])
        size = max(10.0, sw * 6)
        wings = [(tip[0] - size * math.cos(ang + s), tip[1] - size * math.sin(ang + s)) for s in (0.45, -0.45)]
        return (f'<polyline points="{wings[0][0]:.1f},{wings[0][1]:.1f} {tip[0]:.1f},{tip[1]:.1f} '
                f'{wings[1][0]:.1f},{wings[1][1]:.1f}" fill="none" stroke="{stroke}" stroke-width="{sw}" '
                f'stroke-linecap="round" stroke-linejoin="round"/>')

    if len(pts) >= 2 and e.get("endArrowhead"):
        out.append(head(pts[-1], pts[-2]))
    if len(pts) >= 2 and e.get("startArrowhead"):
        out.append(head(pts[0], pts[1]))
    return "".join(out)


def _text(e: dict) -> str:
    size = e.get("fontSize", 20)
    lh = size * e.get("lineHeight", 1.25)
    lines = e.get("text", "").split("\n")
    align = e.get("textAlign", "left")
    anchor, x = {"center": ("middle", e["x"] + e["width"] / 2), "right": ("end", e["x"] + e["width"])}.get(align, ("start", e["x"]))
    family = FONTS.get(e.get("fontFamily", 1), FONTS[2])
    # Excalidraw places each line in a box of height lh; the glyph baseline sits ~0.8em into the em box.
    tspans = "".join(
        f'<tspan x="{x}" y="{e["y"] + i * lh + (lh - size) / 2 + size * 0.82:.1f}">{escape(line) or " "}</tspan>'
        for i, line in enumerate(lines)
    )
    return (f'<text font-family="{escape(family)}" font-size="{size}" fill="{_color(e.get("strokeColor"), "#1e1e1e")}" '
            f'text-anchor="{anchor}" xml:space="preserve">{tspans}</text>')


RENDER = {"rectangle": _rect, "arrow": _arrow, "line": _arrow, "text": _text}


def render_svg(scene: dict) -> tuple[str, float, float]:
    els = [e for e in scene["elements"] if not e.get("isDeleted") and e["type"] in RENDER]
    unknown = {e["type"] for e in scene["elements"] if not e.get("isDeleted")} - set(RENDER)
    if unknown:
        print(f"  ! skipped unsupported element types: {sorted(unknown)}", file=sys.stderr)
    xs, ys = [], []
    for e in els:
        if e["type"] in ("arrow", "line"):
            xs += [e["x"] + p[0] for p in e["points"]]
            ys += [e["y"] + p[1] for p in e["points"]]
        else:
            xs += [e["x"], e["x"] + e["width"]]
            ys += [e["y"], e["y"] + e["height"]]
    minx, miny = min(xs) - PAD, min(ys) - PAD
    w, h = max(xs) - minx + PAD, max(ys) - miny + PAD
    bg = (scene.get("appState") or {}).get("viewBackgroundColor", "#ffffff")
    body = "\n".join(RENDER[e["type"]](e) for e in els)  # element order is z-order
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{minx} {miny} {w} {h}" width="{w}" height="{h}">\n'
           f'<rect x="{minx}" y="{miny}" width="{w}" height="{h}" fill="{bg}"/>\n{body}\n</svg>\n')
    return svg, w, h


def _shrink_png(path: Path) -> None:
    """Flat diagrams fit a 256-colour palette with no visible loss; skip quietly if Pillow is absent."""
    try:
        from PIL import Image
    except ImportError:
        return
    with Image.open(path) as im:
        small = im.convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    small.save(path, optimize=True)




def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="*", type=Path, help="scenes to render (default: every scene in docs/architecture/excalidraw/)")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT, help="output folder (default: docs/assets/diagrams/)")
    ap.add_argument("--scale", type=float, default=1.5, help="PNG scale factor (default 1.5, sharp on retina screens)")
    ap.add_argument("--svg", action="store_true", help="also write the SVG next to the PNG")
    args = ap.parse_args()

    files = args.files or sorted(DEFAULT_SRC.glob("*.excalidraw"))
    if not files:
        print(f"No .excalidraw files found in {DEFAULT_SRC}", file=sys.stderr)
        return 1
    rsvg = shutil.which("rsvg-convert")
    if not rsvg:
        print("rsvg-convert not found: brew install librsvg", file=sys.stderr)
        return 1
    args.out.mkdir(parents=True, exist_ok=True)

    for f in files:
        svg, w, h = render_svg(json.loads(f.read_text(encoding="utf-8")))
        if args.svg:
            (args.out / f"{f.stem}.svg").write_text(svg, encoding="utf-8")
        scale = min(args.scale, MAX_PNG_EDGE / max(w, h))
        png_path = args.out / f"{f.stem}.png"
        subprocess.run([rsvg, "-z", f"{scale:.3f}", "-o", str(png_path)], input=svg.encode("utf-8"), check=True)
        _shrink_png(png_path)
        print(f"rendered {f.name} → {png_path.relative_to(REPO) if png_path.is_relative_to(REPO) else png_path} "
              f"({int(w * scale)}×{int(h * scale)}, {png_path.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
