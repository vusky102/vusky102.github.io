"""Render the link-preview image (assets/og.png, 1200x630) used by LinkedIn and others.

Draws a small lensed black hole with NumPy (stars, Doppler-bright disk, the lensed
far side of the disk arching over the shadow, photon ring) and sets the title
with Pillow, so the share card matches the site without a browser screenshot.

Run:  python3 tools/make_og.py
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1200, 630
OUT = Path(__file__).resolve().parent.parent / "assets" / "og.png"
CENTER = (860, 300)  # black hole position, leaving the left side for type
SCALE = 62.0  # pixels per Schwarzschild radius


def render() -> np.ndarray:
    rng = np.random.default_rng(102)
    y, x = np.mgrid[0:H, 0:W].astype(np.float64)
    u = (x - CENTER[0]) / SCALE
    v = (y - CENTER[1]) / SCALE
    img = np.zeros((H, W, 3))

    # stars, pushed outward near the hole like weak lensing
    for _ in range(900):
        sx, sy = rng.random() * W, rng.random() * H
        dx, dy = sx - CENTER[0], sy - CENTER[1]
        r = np.hypot(dx, dy) / SCALE + 1e-6
        push = 1 + 2.2 / r**2
        sx, sy = CENTER[0] + dx * push, CENTER[1] + dy * push
        if 0 <= sx < W and 0 <= sy < H:
            b = rng.random() ** 3 * 1.4
            tint = np.array([0.75, 0.85, 1.0]) if rng.random() < 0.7 else np.array([1.0, 0.85, 0.7])
            img[int(sy), int(sx)] += tint * b

    def disk_glow(dist, inner, outer):
        x01 = np.clip((dist - inner) / (outer - inner), 0, 1)
        inside = (dist > inner) & (dist < outer)
        dens = np.where(inside, np.exp(-x01 * 3.2) * (1 - x01) ** 0.5, 0)
        hot = np.array([1.0, 0.95, 0.88])
        warm = np.array([1.0, 0.55, 0.2])
        col = hot[None, None] * (1 - x01[..., None]) + warm[None, None] * x01[..., None]
        return col * dens[..., None]

    # near side of the disk: a flat ellipse crossing in front of the shadow
    tilt = 0.16
    d_near = np.hypot(u, v / tilt)
    doppler = np.clip(1 - 0.55 * u / 9.0, 0.4, 1.8) ** 3
    near = disk_glow(d_near, 2.6, 9.5) * doppler[..., None] * 1.9

    # far side, lensed up and over the shadow into an arch
    d_far = np.hypot(u * 0.92, (v + 0.2) / 0.92)
    arch = disk_glow(d_far, 2.0, 4.2) * (v < 0.3)[..., None] * 1.2
    arch += disk_glow(np.hypot(u * 0.92, (v - 0.2) / 0.92), 2.0, 3.0) * (v > 0)[..., None] * 0.5

    shadow = np.hypot(u, v) < 1.55
    ring = np.exp(-(((np.hypot(u, v) - 1.6) / 0.06) ** 2))[..., None] * np.array([1.0, 0.75, 0.5])

    img = img * (~shadow)[..., None] + arch * (~shadow)[..., None] + ring * 1.3
    cover = np.clip(near.max(axis=2, keepdims=True) * 1.6, 0, 1)  # near disk occludes what is behind it
    img = img * (1 - cover) + near
    img = 1 - np.exp(-img * 1.4)  # soft tone curve
    return np.clip(img, 0, 1)


def main() -> None:
    base = Image.fromarray((render() * 255).astype(np.uint8))
    glow = base.filter(ImageFilter.GaussianBlur(18))
    img = Image.blend(base, glow, 0.35)
    img = Image.fromarray(np.clip(np.asarray(img, dtype=np.int32) + np.asarray(base, dtype=np.int32) // 2, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img)
    big = ImageFont.truetype("/System/Library/Fonts/HelveticaNeue.ttc", 104, index=1)
    small = ImageFont.truetype("/System/Library/Fonts/HelveticaNeue.ttc", 30, index=0)
    mono = ImageFont.truetype("/System/Library/Fonts/SFNSMono.ttf", 22)
    draw.text((72, 66), "Seoul · 37.57° N 126.98° E", font=mono, fill=(255, 138, 61))
    draw.text((66, 400), "SON VU", font=big, fill=(238, 241, 255))
    draw.text((72, 520), "Senior Software Engineer · Agentic AI · Full-stack", font=small, fill=(188, 195, 218))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, optimize=True)
    print(f"wrote {OUT.relative_to(OUT.parent.parent)} ({OUT.stat().st_size / 1024:.0f} KiB)")


if __name__ == "__main__":
    main()
