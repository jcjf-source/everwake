#!/usr/bin/env python3
"""
Post-process raw Gemini PNGs from tools/art/reach-raw/*.png into clean,
transparent-background (VP8X) or tileable (VP8) WebP assets in
assets/ui/reach/*.webp matching the exact dimensions of assets/ui/*.webp.

- Flood-fills magenta (#FF00FF) chroma background from borders (and center for 9-slice frames).
- Applies gentle anti-fringe magenta despill on edge pixels so there is zero pink halo.
- Trims tight bounding box, resizes cleanly with Lanczos, and saves WebP.
"""
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "tools" / "art" / "reach-raw"
OUT_DIR = ROOT / "assets" / "ui" / "reach"
OUT_DIR.mkdir(parents=True, exist_ok=True)

SPECS = {
    "frame-seastone":     ("frame",   (384, 384)),
    "frame-tideglass":    ("frame",   (384, 384)),
    "frame-abyssal":      ("frame",   (384, 384)),
    "stone-bg-seastone":  ("tile",    (512, 512)),
    "stone-bg-tideglass": ("tile",    (512, 512)),
    "stone-bg-abyssal":   ("tile",    (512, 512)),
    "btn-beacon":         ("cutout",  (440, 122)),
    "btn-hull":           ("cutout",  (440, 122)),
    "medallion-seastone": ("cutout",  (144, 144)),
    "medallion-beacon":   ("cutout",  (144, 144)),
    "lighthouse-finial":  ("cutout",  (96,  160)),
    "sea-wake-frame":     ("cutout",  (640, 151)),
    "pip-tide":           ("cutout",  (144, 144)),
    "pip-beacon":         ("cutout",  (144, 144)),
    "pip-drowned":        ("cutout",  (144, 144)),
    "divider-beacon":     ("cutout",  (720, 132)),
    "divider-compass":    ("cutout",  (720, 110)),
    "bell-finial":        ("cutout",  (124, 168)),
    "compass-rose":       ("cutout",  (240, 240)),
    "anchor-seal":        ("cutout",  (176, 196)),
    "corner-cleat":       ("cutout",  (144, 144)),
}


def is_magenta(r: int, g: int, b: int, strict: bool = False) -> bool:
    """Detect chroma magenta pixels without eating warm ember/bronze pixels."""
    # Magenta has high R, high B, and much lower G.
    # Warm ember has high R, medium G, low B.
    min_rb = r if r < b else b
    diff_g = min_rb - g
    if strict:
        return r > 180 and b > 170 and diff_g > 95
    return r > 120 and b > 110 and diff_g > 45 and (b - g) > 35


def remove_magenta_bg(img: Image.Image, hollow_center: bool = False) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    visited = bytearray(w * h)
    q = deque()

    def seed(x: int, y: int):
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or is_magenta(r, g, b):
            visited[idx] = 1
            q.append((x, y))

    # Seed from all 4 outer edges
    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    # For 9-slice frames, also seed from the center interior
    if hollow_center:
        cx, cy = w // 2, h // 2
        for dy in range(-20, 21, 5):
            for dx in range(-20, 21, 5):
                seed(cx + dx, cy + dy)

    # Also seed any interior enclosed magenta pockets (rings, wheel spokes, chain loops)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a >= 16 and is_magenta(r, g, b, strict=False) and (min(r, b) - g) > 62:
                seed(x, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, a = px[nx, ny]
                    if a < 16 or is_magenta(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Soft feather + magenta despill on a 2-pixel rim adjacent to transparent pixels
    for _ in range(2):
        to_fade = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                # Check 4-neighbors for transparency
                adj = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj = True
                        break
                if not adj:
                    continue
                # Despill magenta cast on border pixels
                magenta_excess = min(r, b) - g
                if magenta_excess > 12:
                    # Drop alpha proportionally if strongly magenta, and neutralize R/B towards G
                    new_a = max(0, int(a * max(0.0, 1.0 - (magenta_excess - 12) / 55.0)))
                    new_r = min(r, g + 14) if b > g + 20 else r
                    new_b = min(b, g + 14)
                    to_fade.append((x, y, (new_r, g, new_b, new_a)))
        for x, y, val in to_fade:
            px[x, y] = val

    return rgba


def trim_alpha(img: Image.Image) -> Image.Image:
    bbox = img.getbbox()
    return img.crop(bbox) if bbox else img


def fit_inside(img: Image.Image, target_wh: tuple[int, int]) -> Image.Image:
    tw, th = target_wh
    iw, ih = img.size
    scale = min(tw / iw, th / ih)
    nw = max(1, round(iw * scale))
    nh = max(1, round(ih * scale))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def process_one(asset_id: str):
    raw_path = RAW_DIR / f"{asset_id}.png"
    if not raw_path.exists():
        print(f"miss  {asset_id}")
        return
    kind, target = SPECS[asset_id]
    img = Image.open(raw_path)

    if kind == "tile":
        out = img.convert("RGB").resize(target, Image.Resampling.LANCZOS)
        out_path = OUT_DIR / f"{asset_id}.webp"
        out.save(out_path, "WEBP", quality=84, method=6)
    elif kind == "frame":
        cut = trim_alpha(remove_magenta_bg(img, hollow_center=True))
        out = cut.resize(target, Image.Resampling.LANCZOS)
        out_path = OUT_DIR / f"{asset_id}.webp"
        out.save(out_path, "WEBP", quality=88, method=6)
    else:
        cut = trim_alpha(remove_magenta_bg(img, hollow_center=False))
        out = fit_inside(cut, target)
        out_path = OUT_DIR / f"{asset_id}.webp"
        out.save(out_path, "WEBP", quality=88, method=6)

    kb = out_path.stat().st_size / 1024
    print(f"ok    {asset_id:20s} -> {out.size[0]}x{out.size[1]}  ({kb:.1f} KB)")


def main():
    import sys
    ids = sys.argv[1:] if len(sys.argv) > 1 else list(SPECS.keys())
    for aid in ids:
        if aid in SPECS:
            process_one(aid)


if __name__ == "__main__":
    main()
