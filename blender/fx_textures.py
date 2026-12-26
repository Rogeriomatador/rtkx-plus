"""Light that runs over a piece: small grey pictures that repeat without a seam in both directions.

Made with numpy from a few numbers, so nothing is downloaded and every engine shows the same picture.
"""
import math
import struct
import zlib

import numpy as np

WIDE, HIGH = 256, 128
TAU = math.tau


def smooth(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def axes():
    return np.meshgrid((np.arange(WIDE) + .5) / WIDE, (np.arange(HIGH) + .5) / HIGH)


def noise(u, v, nu, nv, seed):
    """Smooth random values on nu by nv cells that repeat. u and v may be any number."""
    grid = np.random.default_rng(seed).random((nv, nu))
    x, y = np.asarray(u) * nu, np.asarray(v) * nv
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = x - i, y - j
    a, b = a * a * a * (a * (a * 6 - 15) + 10), b * b * b * (b * (b * 6 - 15) + 10)

    def at(p, q):
        return grid[q % nv, p % nu]
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b


def cloud(u, v, nu, nv, seed, parts=4):
    total = sum(noise(u, v, nu << k, nv << k, seed + k) * .5 ** k for k in range(parts))
    return total / sum(.5 ** k for k in range(parts))


def cell(u, v, nu, nv, seed):
    """Distance to the nearest and to the second nearest of points spread over nu by nv cells."""
    rng = np.random.default_rng(seed)
    px, py = rng.random((nv, nu)) * .8 + .1, rng.random((nv, nu)) * .8 + .1
    x, y = u * nu, v * nv
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    d = np.stack([np.hypot(i + p + px[(j + q) % nv, (i + p) % nu] - x, j + q + py[(j + q) % nv, (i + p) % nu] - y) for p in (-1, 0, 1) for q in (-1, 0, 1)])
    d.partition(1, axis=0)
    return d[0], d[1]


def streaks():
    """Long thin lines of light of different lengths, bright at the head."""
    u, v = axes()
    out, rng = np.zeros_like(u), np.random.default_rng(3)
    for _ in range(26):
        x, y, long, thick, power = rng.random(), rng.random(), rng.uniform(.25, .8), rng.uniform(.008, .035), rng.uniform(.45, 1)
        t = ((u - x) % 1) / long
        side = np.abs((v - y + .5) % 1 - .5) / (thick * np.sqrt(np.clip(t, .02, 1)))
        out = np.maximum(out, power * smooth(0, .75, t) * smooth(1, .9, t) * smooth(1, .15, side))
    return out


def wisps():
    """Torn smoke pulled along: soft bodies with sharp gaps."""
    u, v = axes()
    bend = (cloud(u, v, 3, 2, 11, 3) - .5) * .5
    body = cloud(u + bend * .3, v + bend, 3, 5, 21, 4)
    fine = 1 - np.abs(cloud(u + bend * .4, v + bend * 1.4, 3, 8, 31, 3) * 2 - 1)
    return smooth(.42, .72, body * .62 + fine * .38) * (.55 + .45 * smooth(.55, .95, fine))


def veins():
    """A net of thin bright cracks with a soft light around them."""
    u, v = axes()
    x, y = u + (cloud(u, v, 5, 3, 41, 3) - .5) * .16, v + (cloud(u, v, 5, 3, 51, 3) - .5) * .3
    a, b = cell(x, y, 7, 4, 61)
    edge = b - a
    return np.maximum(smooth(.11, .02, edge), .38 * smooth(.42, .0, edge)) * (.45 + .55 * smooth(.3, .6, cloud(u, v, 4, 2, 71, 2)))


def cells():
    """Light on the bottom of clear water."""
    u, v = axes()
    x, y = u + (cloud(u, v, 4, 2, 81, 3) - .5) * .2, v + (cloud(u, v, 4, 2, 91, 3) - .5) * .36
    a, b = cell(x, y, 6, 3, 101)
    c, d = cell(x + .31, y + .17, 9, 5, 111)
    return np.clip(smooth(.5, 0, b - a) ** 2.4 + .6 * smooth(.45, 0, d - c) ** 2.6, 0, 1)


def sparkle():
    """Loose points and small four-pointed stars."""
    u, v = axes()
    out, rng = np.zeros_like(u), np.random.default_rng(7)
    for k in range(70):
        x, y, size = rng.random(), rng.random(), rng.uniform(.006, .016) if k > 11 else rng.uniform(.035, .075)
        p, q = np.abs((u - x + .5) % 1 - .5) * 2 / size, np.abs((v - y + .5) % 1 - .5) / size
        star = np.clip(1 - (np.sqrt(p) + np.sqrt(q)) * .92, 0, 1) if k <= 11 else np.clip(1 - np.hypot(p, q), 0, 1)
        out = np.maximum(out, np.clip(star * 2.4, 0, 1) * rng.uniform(.5, 1))
    return out


def bands():
    """Wide soft waves that cross the piece, one after the other."""
    u, v = axes()
    slant = u * 3 + v + (cloud(u, v, 3, 2, 121, 2) - .5) * .5
    t = slant % 1
    return smooth(0, .78, t) ** 1.6 * smooth(1, .9, t)


KINDS = {f.__name__: f for f in (streaks, wisps, veins, cells, sparkle, bands)}


def make(name):
    """The picture as numbers 0 to 1, [HIGH, WIDE]. `_cut` at the end of the name: the sides fade out."""
    kind = name[:-4] if name.endswith('_cut') else name
    g = np.clip(KINDS[kind](), 0, 1)
    if kind != name:
        v = (np.arange(HIGH) + .5) / HIGH
        g = g * smooth(0, .3, np.minimum(v, 1 - v))[:, None]
    return g


def png(g):
    """White, with the picture as opacity: what decals and particles of the engines expect."""
    a = np.round(np.clip(g, 0, 1) * 255).astype(np.uint8)
    rows = np.full((a.shape[0], a.shape[1] * 4), 255, np.uint8)
    rows[:, 3::4] = a[::-1]  # A picture starts at the top; V starts at the bottom.
    raw = b''.join(b'\0' + r.tobytes() for r in rows)

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', a.shape[1], a.shape[0], 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
