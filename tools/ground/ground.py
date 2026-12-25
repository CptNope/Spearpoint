#!/usr/bin/env python3
"""Paints the ground textures in assets/ground.webp (ADR 0061), one under the other: grass, dirt, rock, sand, soft
mottling that is laid over them all at a larger size, and wood for the bridges.

    python3 tools/ground/ground.py [out.webp]        (needs numpy, scipy, cairocffi and Pillow)

Each one repeats without a seam: the noise is made in the frequency domain, the pebbles and slabs are measured across the
edges, and every blade of grass that crosses an edge is drawn on both sides. The game keeps deciding the ground's colour
(terrain.js), so a texture only says how much lighter, darker, warmer or cooler than that each spot is: every channel
averages MEAN, and the shader divides by it."""
import sys
import numpy as np
import cairocffi as cairo
from PIL import Image
from scipy.spatial import cKDTree

N, MEAN = 512, 0.22   # MEAN is linear light; src/ground.js has the same number
rng = np.random.default_rng(61)
yy, xx = np.mgrid[0:N, 0:N].astype(float)


def noise(lo, hi, stretch=(1, 1)):
    """band-limited noise that wraps around: features between N/hi and N/lo pixels, mean 0, deviation 1"""
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * N * stretch[0], np.fft.fftfreq(N) * N * stretch[1], indexing='ij')
    f = np.hypot(fx, fy)
    out = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1), 0)).real
    return (out - out.mean()) / out.std()


def cells(n, wobble=0, k=2):
    """distances to the nearest k of n points, and which point is nearest, across the edges"""
    pts = rng.random((n, 2)) * N
    x, y = (xx + wobble * noise(3, 14)) % N, (yy + wobble * noise(3, 14)) % N
    d, i = cKDTree(pts, boxsize=N).query(np.stack([y, x], -1), k=k, workers=-1)
    return d, i, pts, x, y


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def light(h, k):
    """shade a height map from the upper left"""
    return k * ((h - np.roll(h, (2, 2), (0, 1))) + 0.5 * (h - np.roll(h, 1, 0)))


def grass():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, N, N)
    c = cairo.Context(s)
    c.set_source_rgb(0.20, 0.24, 0.13)
    c.paint()
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    clump, dry = noise(5, 14), noise(5, 16)
    n = 15000
    for i in range(n):
        t = i / n   # later blades stand on top, and catch more light
        x, y = rng.random(2) * N
        a = rng.normal(0, 0.9) + clump[int(y), int(x)] * 0.7 - np.pi / 2
        length, w = rng.uniform(8, 20) * (0.8 + 0.2 * t), rng.uniform(1.0, 2.4)
        v = 0.26 + 0.40 * t + rng.normal(0, 0.06) + 0.05 * clump[int(y), int(x)]
        d = np.clip(0.12 * dry[int(y), int(x)] + rng.normal(0, 0.3), -0.4, 1)
        col = np.clip([v * (0.86 + 0.26 * d), v * 1.0, v * (0.58 - 0.08 * d)], 0, 1)
        bend = rng.normal(0, 4)
        ex, ey = np.cos(a) * length, np.sin(a) * length
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if not (-30 < x + ox < N + 30 and -30 < y + oy < N + 30):
                    continue
                c.move_to(x + ox, y + oy)
                c.curve_to(x + ox + ex * 0.4, y + oy + ey * 0.4, x + ox + ex * 0.8 + bend, y + oy + ey * 0.8, x + ox + ex + bend, y + oy + ey)
                c.set_line_width(w)
                c.set_source_rgb(*col)
                c.stroke()
    return np.frombuffer(s.get_data(), np.uint8).reshape(N, N, 4)[..., 2::-1] / 255.0


def stones(n, size, hide):
    """scattered pebbles: a height map and each pebble's own shade; hide is the share of the points with no pebble"""
    d, i, pts, x, y = cells(n, 3, 1)
    r = size * (0.55 + 0.9 * rng.random(n) ** 2) * (rng.random(n) > hide)
    h = np.sqrt(np.clip(1 - (d / np.maximum(r[i], 0.01)) ** 2, 0, 1)) * (r[i] > 0)
    return h * r[i], rng.normal(0, 1, n)[i], h > 0


def dirt():
    v = 0.44 + 0.045 * noise(3, 20) + 0.04 * noise(20, 90) + 0.03 * noise(90, 250)
    v += light(noise(6, 60) * 1.2, 0.02)
    d, *_ = cells(60, 16)
    v -= 0.10 * step(2.2, 0.4, d[..., 1] - d[..., 0]) * step(-0.3, 0.8, noise(2, 6))   # a few dry cracks
    warm = 0.018 * noise(4, 14)
    for n, size, hide in ((2600, 3.0, 0.35), (420, 7.5, 0.45)):
        h, shade, on = stones(n, size, hide)
        shadow = np.roll(on, (3, 3), (0, 1)) & ~on
        v = np.where(on, 0.47 + 0.07 * shade + light(h, 0.055), v - 0.13 * shadow)
        warm = np.where(on, 0.035 * shade - 0.03, warm)
    return np.stack([v * (1.08 + warm), v, v * (0.86 - warm)], -1)


def rock():
    v, tilt = np.full((N, N), 0.45), np.zeros((N, N))
    for n, wob, crack, k in ((22, 5, 4.5, 0.9), (90, 3.5, 2.4, 0.6), (380, 2.5, 1.4, 0.35)):
        d, i, pts, x, y = cells(n, wob)
        gx, gy = rng.normal(0, 1, n)[i[..., 0]], rng.normal(0, 1, n)[i[..., 0]]   # each slab leans its own way
        dx, dy = (x - pts[i[..., 0], 1] + N / 2) % N - N / 2, (y - pts[i[..., 0], 0] + N / 2) % N - N / 2
        size = N / np.sqrt(n)
        v += k * (0.075 * (gx * dx + gy * dy) / size + 0.055 * rng.normal(0, 1, n)[i[..., 0]])
        e = d[..., 1] - d[..., 0]
        v += k * (0.10 * step(crack * 3, crack, e) - 0.30 * step(crack, 0.2, e))   # a worn, lit rim, then the crack itself
    v += 0.03 * noise(4, 24) + 0.028 * noise(24, 110) + 0.03 * noise(110, 256) + light(noise(10, 80), 0.018)
    warm = 0.025 * noise(5, 16)
    return np.stack([v * (1.03 + warm), v, v * (0.95 - warm)], -1)


def sand():
    # wind ripples: bent stripes, 14 to a tile, broken up where the noise says so
    phase = 2 * np.pi * (14 * yy / N + 3 * xx / N) + 1.5 * noise(1, 4) + 0.35 * noise(4, 12)
    rip = np.sin(phase) + 0.35 * np.sin(2 * phase + 0.8)
    v = 0.47 + 0.038 * rip * (0.55 + 0.45 * step(-1, 1, noise(1, 4))) + 0.02 * noise(3, 20) + 0.026 * noise(120, 256)
    h, shade, on = stones(900, 2.6, 0.7)
    v = np.where(on, 0.45 + 0.09 * shade + light(h, 0.05), v)
    warm = 0.012 * noise(4, 12)
    return np.stack([v * (1.06 + warm), v, v * (0.86 - warm)], -1)


def mottle():
    # soft patches of light and dark, warm and cool, seen across many metres: they hide that the others repeat
    v = 0.47 + 0.05 * noise(3, 9) + 0.035 * noise(9, 28) + 0.02 * noise(28, 90) + 0.012 * noise(90, 200)
    warm = 0.03 * noise(3, 10)
    return np.stack([v * (1 + warm), v, v * (1 - warm)], -1)


def wood():
    # sawn boards, the grain running across the picture: long streaks, a few bent around knots, checks and saw marks
    y = yy + 2.2 * noise(1, 5) + 0.8 * noise(4, 14)
    for ky, kx, r in zip(rng.random(7) * N, rng.random(7) * N, rng.uniform(5, 11, 7)):
        dx, dy = (xx - kx + N / 2) % N - N / 2, (yy - ky + N / 2) % N - N / 2
        y = y + np.sign(dy) * r * np.exp(-(dx / (3.2 * r)) ** 2 - (np.abs(dy) / (2.2 * r))) * -1
    grain = noise(5, 250, (1, 14))
    rows = (y % N)
    lo = np.floor(rows).astype(int) % N
    f = rows - np.floor(rows)
    cols = xx.astype(int)
    g = grain[lo, cols] * (1 - f) + grain[(lo + 1) % N, cols] * f
    v = 0.46 + 0.075 * g + 0.02 * noise(60, 250, (1, 5)) + 0.03 * noise(2, 10)
    check = noise(8, 120, (1, 30))
    v -= 0.22 * step(2.1, 2.9, check[lo, cols])
    warm = 0.03 * noise(3, 12) + 0.015 * g
    return np.stack([v * (1.06 + warm), v, v * (0.9 - warm)], -1)


def level(img):
    """even out slow drifts in brightness (they'd show as a pattern), then bring every channel's mean to MEAN"""
    lin = np.clip(img, 0.02, 1) ** 2.2
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N))
    slow = np.fft.ifft2(np.fft.fft2(lin.mean(-1)) * np.exp(-(f / 2.2) ** 2)).real
    lin = lin / slow[..., None]
    for _ in range(4):
        lin = np.clip(lin * MEAN / lin.mean((0, 1)), 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/ground.webp'
    sheet = np.concatenate([level(f()) for f in (grass, dirt, rock, sand, mottle, wood)])
    Image.fromarray((sheet * 255 + 0.5).astype(np.uint8)).save(out, quality=82, method=6)
    print(out)
