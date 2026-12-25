"""Make the sprite sheet for smoke, fire and dust (ADR 0059): assets/fx/puffs.webp, 4 x 4 tiles.

    pip install numpy scipy pillow
    python3 tools/fx/puffs.py assets/fx/puffs.webp

Each billow is a small 3D cloud grown from noise. What's stored isn't a picture of it but what the game needs to light it
itself: red and green are which way its surface faces, blue is how open it is to the sky (dark in the folds), alpha is
how thick it is. The last row holds plain shapes: a star flash, a glow, a dirt spray and a scrap of flame.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

T, N, D = 256, 168, 76   # tile size, and the cells each cloud is grown in
rng = np.random.default_rng(7)
yy, xx = np.mgrid[1:-1:T * 1j, -1:1:T * 1j]

def noise(shape, sizes):   # soft 3D noise, big shapes plus finer ones, about -1 to 1
    out = np.zeros(shape, np.float32); amp = 1.0
    for s in sizes:
        small = rng.standard_normal([max(4, int(k / s) + 3) for k in shape]).astype(np.float32)
        big = ndimage.zoom(small, [k / (q - 2) for k, q in zip(shape, small.shape)], order=3)[:shape[0], :shape[1], :shape[2]]
        out += big * amp; amp *= 0.56
    return out / out.std()

def billow(lumps, rough, soft, squash=1.0, shred=0.0):
    z, y, x = np.meshgrid(np.linspace(-0.62, 0.62, D), np.linspace(1, -1, N), np.linspace(-1, 1, N), indexing='ij'); z, y, x = (a.astype(np.float32) for a in (z, y, x))
    d = np.full(x.shape, 9, np.float32)   # a cluster of balls, blended together
    for k in range(lumps):
        a, r = rng.uniform(0, 2 * np.pi), rng.uniform(0.1, 0.46) if k else 0; s = rng.uniform(0.24, 0.44) if k else 0.5
        c = (rng.uniform(-0.18, 0.18), np.sin(a) * r * squash, np.cos(a) * r); q = np.sqrt((z - c[0]) ** 2 + ((y - c[1]) / squash) ** 2 + (x - c[2]) ** 2) - s
        h = np.clip(0.5 + 0.5 * (d - q) / 0.12, 0, 1); d = d * (1 - h) + q * h - 0.12 * h * (1 - h)
    d += noise(x.shape, (36, 18, 9, 5)) * rough
    if shred: d += np.maximum(0, noise(x.shape, (20, 10))) * shred
    dens = np.clip(-d / soft, 0, 1); dens *= np.clip((0.97 - np.sqrt(x * x + y * y)) / 0.12, 0, 1)
    step = dens * 14 / D; t = np.exp(-np.cumsum(step[::-1], 0))[::-1]; w = step * t   # seen from +z
    a = 1 - np.exp(-step.sum(0)); W = np.maximum(w.sum(0), 1e-4)
    g = ndimage.gaussian_filter(dens, 2.6); gz, gy, gx = np.gradient(g); L = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-5
    nx, ny, nz = (-(gx / L) * w).sum(0) / W, ((gy / L) * w).sum(0) / W, (-(gz / L) * w).sum(0) / W
    up = np.exp(-np.cumsum(ndimage.gaussian_filter(dens, 1.4), 1) * 5.0 / N); fold = np.exp(-ndimage.gaussian_filter(dens, 6) * 1.1)
    sky = ((0.55 * up + 0.45 * fold / fold.max()) * w).sum(0) / W
    m = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2) + 1e-4; return nx / m, ny / m, np.clip(sky, 0, 1), a

def tile(nx, ny, b, a):
    t = np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, b, a]); k = T / len(t); return t if k == 1 else np.clip(ndimage.zoom(t, (k, k, 1), order=1), 0, 1)
def bleed(t):   # carry colours into the empty part, so shrinking the sprite doesn't grey its edges
    i = ndimage.distance_transform_edt(t[..., 3] < 0.02, return_distances=False, return_indices=True); t[..., :3] = t[i[0], i[1], :3]; return t
flat = np.full((T, T), 0.0)
tiles = [bleed(tile(*billow(9, 0.06, 0.34))) for _ in range(6)]                       # 0-5 thick smoke
tiles += [bleed(tile(*billow(7, 0.09, 0.7, shred=0.08))) for _ in range(2)]             # 6-7 thin, torn smoke
tiles += [bleed(tile(*billow(12, 0.07, 0.2))) for _ in range(4)]                     # 8-11 tight, boiling: fireballs
r, th = np.hypot(xx, yy), np.arctan2(yy, xx)
spike = np.zeros_like(r)
for k in range(9): spike = np.maximum(spike, np.clip(1 - np.abs((th - (k * 0.698 + rng.uniform(-0.2, 0.2)) + np.pi) % (2 * np.pi) - np.pi) / 0.16, 0, 1) * np.clip(1 - r / rng.uniform(0.6, 0.98), 0, 1))
star = np.clip(spike ** 1.2 * 1.1 + 1.1 * np.exp(-(r / 0.36) ** 2), 0, 1)
tiles.append(tile(flat, flat, star, star))                                             # 12 flash
tiles.append(tile(flat, flat, np.ones_like(r), np.clip(1 - r, 0, 1) ** 2.2))           # 13 glow
spray = np.zeros((T, T))
for _ in range(420):   # 14 dirt thrown up in a fan
    a, l = rng.normal(0, 0.36), rng.uniform(0.35, 1.75); x0, y0 = np.sin(a) * l * 0.62, -0.92 + np.cos(a) * l; s = rng.uniform(0.008, 0.03) * (1.3 - l * 0.4)
    u, v = (xx - x0) * np.cos(a) - (yy - y0) * np.sin(a), (xx - x0) * np.sin(a) + (yy - y0) * np.cos(a); spray = np.maximum(spray, np.clip(1.5 - np.hypot(u, v / 4) / s, 0, 1) * (1.15 - l * 0.45))
core = np.clip(1 - np.abs(xx) / (0.10 + 0.32 * (yy + 1) / 2 + 1e-3), 0, 1) * np.clip(1 - (yy + 1) / 1.75, 0, 1) ** 0.7; spray = np.clip(np.maximum(spray, core * (0.75 + 0.5 * noise((1, T, T), (20, 9))[0] * 0.5)), 0, 1)
tiles.append(tile(flat, flat + 0.3, 0.55 + 0.45 * (yy + 1) / 2, spray))
nz = noise((1, T, T), (46, 22, 11))[0]; lick = 0.52 * (1 - ((yy + 1) / 2) ** 1.5) + 0.09 * nz; fl = np.clip((lick - np.abs(xx + 0.12 * np.sin(yy * 4))) / 0.22, 0, 1) * np.clip((yy + 0.98) / 0.25, 0, 1) * np.clip((0.95 - yy) / 0.2, 0, 1)
tiles.append(tile(flat, flat, np.clip(fl * 1.1, 0, 1), fl))                            # 15 a lick of flame
sheet = np.vstack([np.hstack(tiles[i:i + 4]) for i in range(0, 16, 4)])
im = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'); im.save(sys.argv[1], 'WEBP', quality=82, alpha_quality=85, method=6, exact=True)
if len(sys.argv) > 2:   # a look at it: lit from the upper left, on a dusk sky
    s = sheet; n = s[..., :2] * 2 - 1; nz = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1)); lit = np.clip(n[..., 0] * -0.6 + n[..., 1] * 0.62 + nz * 0.5, 0, 1)
    c = (0.16 + 0.5 * s[..., 2:3] * np.array([.8, .9, 1]) * 0.5 + lit[..., None] * np.array([1, .86, .69]) * 0.55 * (0.35 + 0.65 * s[..., 2:3])); a = s[..., 3:4]
    Image.fromarray((np.clip(c * a + np.array([.62, .55, .5]) * (1 - a), 0, 1) * 255).astype(np.uint8)).save(sys.argv[2])
