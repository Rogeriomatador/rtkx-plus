"""What happens on the screen, over a finished picture: color, ink frames, speed lines, flash, bars and title.

The same steps as in the players. Pictures are sRGB, 0 to 1, first row at the top.
"""
import math

import numpy as np

import fx_time as clock


def at(fx, t):
    """The effects seen at a moment, each with its power now."""
    return [{**e, 'now': float(clock.sample(e['power'], t))} for e in fx.get('screen', []) if e['at'][0] <= t < e['at'][1]]


def project(p, eye, view, fov, wide=16 / 9):
    """Where a point is seen: x and y from the middle, in halves of the picture height. The middle when it is behind."""
    q = (p - eye) @ view[:3, :3]
    away = -q[2]
    if away < .05:
        return np.zeros(2)
    out = np.array([q[0], q[1]]) / away / math.tan(fov / 2)
    return out.clip([-wide, -1], [wide, 1])  # Not far outside, or the lines only cross the screen.


def chance(i, frame, seed):
    x = np.sin(i * 127.1 + frame * 311.7 + seed * 74.7) * 43758.5453
    return x - np.floor(x)


def lines(size, e, t, spot):
    """How much of a speed line covers each pixel."""
    w, h = size
    x, y = np.meshgrid((np.arange(w) + .5 - w / 2) / (h / 2) - spot[0], (h / 2 - np.arange(h) - .5) / (h / 2) - spot[1])
    r, a, frame = np.hypot(x, y), np.arctan2(y, x) / math.tau % 1 * e['count'], math.floor((t - e['at'][0]) / e['every'] + 1e-6)
    i = np.floor(a)
    mid = i + .2 + .6 * chance(i, frame, e['seed'])
    tip = e['inner'] * (1 + .6 * chance(i, frame, e['seed'] + 1))
    half = (.012 + .03 * chance(i, frame, e['seed'] + 2)) * (r - tip)
    off = np.abs(a - mid) / e['count'] * math.tau * r
    return np.clip((half - off) * h / 2 + .5, 0, 1) * (r > tip)


def grade(p, e):
    k = e['now']
    q = p * np.array(e['color'])
    grey = (q @ [.299, .587, .114])[..., None]
    q = grey + (q - grey) * (1 + e['saturation'])
    q = (q - .5) * (1 + e['contrast']) + .5 + e['brightness']
    return p + (np.clip(q, 0, 1) - p) * k


def ink(p, e, t):
    look = e['looks'][min(int((t - e['at'][0]) / e['every'] + 1e-6), len(e['looks']) - 1)]
    k = np.clip(((p @ [.299, .587, .114]) - e['level'] + .06) / .12, 0, 1)
    k = (k * k * (3 - 2 * k))[..., None]
    return p + (np.array(look[0]) * (1 - k) + np.array(look[1]) * k - p) * e['now']


def title(size, e):
    """The letters as opacity, drawn by Blender itself."""
    import blf
    import imbuf
    w, h = size
    high = max(8, int(e['size'] * h * 1.38))
    blf.size(0, high)
    gap = e['spacing'] * e['size'] * h
    wide = [blf.dimensions(0, c)[0] if c != ' ' else high * .28 for c in e['text']]
    x = e['pos'][0] * w - (sum(wide) + gap * (len(wide) - 1)) / 2
    ib = imbuf.new((w, h))
    blf.color(0, 1, 1, 1, 1)
    with blf.bind_imbuf(0, ib):
        for c, step in zip(e['text'], wide):
            blf.position(0, x, (1 - e['pos'][1]) * h - e['size'] * h / 2, 0)
            blf.draw_buffer(0, c)
            x += step + gap
    import os
    import tempfile
    file = os.path.join(tempfile.mkdtemp(), 't.png')
    imbuf.write(ib, filepath=file)
    out = load(file)[..., 0]
    os.remove(file)
    os.rmdir(os.path.dirname(file))
    return out


def load(file):
    import bpy
    im = bpy.data.images.load(file)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, :3].astype(float)


def draw(p, effects, t, spots, letters=title):
    h, w = p.shape[:2]
    for e in effects:
        kind, k = e['kind'], e['now']
        color = np.array(e['color']) if 'color' in e else None
        if kind == 'grade':
            p = grade(p, e)
        elif kind == 'impact':
            p = ink(p, e, t)
        elif kind == 'lines':
            p = p + (color - p) * (lines((w, h), e, t, spots[e['on']]) * k)[..., None]
        elif kind == 'flash':
            p = p + (color - p) * k
        elif kind == 'bars':
            n = int(round(h * k))
            if n:
                p = p.copy()
                p[:n] = p[-n:] = color
        elif kind == 'title':
            p = p + (color - p) * (letters((w, h), e) * k)[..., None]
    return p


def paint(file, effects, t, spots):
    import bpy
    p = np.clip(draw(load(file), effects, t, spots), 0, 1)
    h, w = p.shape[:2]
    im = bpy.data.images.new('screen', w, h)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([p, np.ones((h, w, 1))], 2)[::-1].astype(np.float32).ravel())
    im.filepath_raw, im.file_format = file, 'PNG'
    im.save()
    bpy.data.images.remove(im)
