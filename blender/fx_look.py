"""Measure a reference image and compare it with rendered shots. Runs in a background Blender, which reads
PNG, JPEG and WebP and brings numpy. Numbers point to what differs; they do not replace looking at the sheet.

blender --background --factory-startup --python-exit-code 1 --python fx_look.py -- look IMAGE OUT [x0,y0,x1,y1 ...]
blender ... -- compare IMAGE OUT fx.json PREFIX
"""
import json
import os
import sys

import numpy as np

LUMA = np.array([.2126, .7152, .0722])


def load(file):
    import bpy
    im = bpy.data.images.load(os.path.abspath(file))
    w, h = im.size
    if not w or not h:
        raise ValueError('Cannot read image ' + os.path.basename(file))
    data = np.empty(w * h * im.channels, np.float32)
    im.pixels.foreach_get(data)
    data = data.reshape(h, w, im.channels)[::-1].astype(float)
    deep = im.is_float
    bpy.data.images.remove(im)
    if deep:  # 16-bit files arrive in linear light.
        c = np.clip(data[..., :3], 0, 1)
        data[..., :3] = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    if data.shape[2] == 1:
        data = data.repeat(3, 2)
    return data[..., :3] * data[..., 3:4] if data.shape[2] == 4 else data[..., :3]


def save(file, a):
    import bpy
    h, w = a.shape[:2]
    im = bpy.data.images.new('out', w, h, alpha=False)
    im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = file, 'PNG'
    im.save()
    bpy.data.images.remove(im)


def resize(a, w, h):
    """Area average when shrinking, bilinear when growing."""
    for axis, n in ((0, h), (1, w)):
        m = a.shape[axis]
        a = np.moveaxis(a, axis, 0)
        if n < m:
            total = np.concatenate([np.zeros((1,) + a.shape[1:]), np.cumsum(a, 0)])
            edge = np.linspace(0, m, n + 1)
            low = np.minimum(edge.astype(int), m - 1)
            part = total[low] + a[low] * (edge - low).reshape((-1,) + (1,) * (a.ndim - 1))
            a = np.diff(part, axis=0) * n / m
        else:
            x = np.clip((np.arange(n) + .5) * m / n - .5, 0, m - 1)
            i = np.minimum(x.astype(int), m - 2) if m > 1 else x.astype(int) * 0
            t = (x - i).reshape((-1,) + (1,) * (a.ndim - 1))
            a = a[i] * (1 - t) + a[np.minimum(i + 1, m - 1)] * t
        a = np.moveaxis(a, 0, axis)
    return a


def code(c):
    return '#%02x%02x%02x' % tuple(int(round(float(x) * 255)) for x in np.clip(c, 0, 1))


def palette(px, k=6):
    """Real colours of the picture, darkest to lightest, with their share. Small areas count when the colour stands apart."""
    px = px.reshape(-1, 3)
    if len(px) > 200000:
        px = px[::len(px) // 200000 + 1]
    cell = (np.clip(px, 0, .9999) * 20).astype(int)
    _, where, count = np.unique(cell @ [400, 20, 1], return_inverse=True, return_counts=True)
    where = where.ravel()
    mean = np.stack([np.bincount(where, px[:, i]) for i in range(3)], 1) / count[:, None]
    share = count / len(px)
    picked = [int(share.argmax())]  # The background, as a rule.
    while len(picked) < min(k, len(count)):
        apart = np.sqrt(((mean[:, None] - mean[picked][None]) ** 2).sum(2)).min(1)
        value = np.where((share > .0015) & (apart > .1), share ** .35 * apart, 0)
        if value.max() <= 0:
            break
        picked.append(int(value.argmax()))
    near = ((mean[:, None] - mean[picked][None]) ** 2).sum(2).argmin(1)
    total = [(mean[p], float(share[near == i].sum())) for i, p in enumerate(picked)]
    return sorted(total, key=lambda x: float(x[0] @ LUMA))


def regions(light, floor):
    """Boxes of bright parts on a coarse grid, largest first."""
    on = light > floor
    left = on.copy()
    out = []
    for y, x in np.argwhere(on):
        if not left[y, x]:
            continue
        stack, cells = [(y, x)], []
        left[y, x] = False
        while stack:
            a, b = stack.pop()
            cells.append((a, b))
            for i in range(max(a - 1, 0), min(a + 2, on.shape[0])):
                for j in range(max(b - 1, 0), min(b + 2, on.shape[1])):
                    if left[i, j]:
                        left[i, j] = False
                        stack.append((i, j))
        q = np.array(cells)
        out.append((len(q), q[:, 1].min(), q[:, 0].min(), q[:, 1].max() + 1, q[:, 0].max() + 1))
    return sorted(out, reverse=True)


def look(image, out, boxes):
    a = load(image)
    h, w = a.shape[:2]
    result = {'size': [w, h], 'palette': [[code(c), round(s, 3)] for c, s in palette(a, 8)]}
    k = max(1, round(max(w, h) / 160))
    small = resize(a, max(1, w // k), max(1, h // k)) @ LUMA
    base = float(np.median(small))
    found = regions(small, base + .3 * (1 - base))
    result['bright'] = [[int(x0 * w / small.shape[1]), int(y0 * h / small.shape[0]), int(x1 * w / small.shape[1]), int(y1 * h / small.shape[0])] for n, x0, y0, x1, y1 in found[:12] if n > 2]
    crops = []
    for i, (x0, y0, x1, y1) in enumerate(boxes):
        if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
            raise ValueError('Box %d is outside the image %dx%d' % (i + 1, w, h))
        c = a[y0:y1, x0:x1]
        zoom = min(1000 / max(c.shape[:2]), 8)
        save(os.path.join(out, 'crop-%d.png' % (i + 1)), np.clip(resize(c, max(1, round(c.shape[1] * zoom)), max(1, round(c.shape[0] * zoom))), 0, 1))
        light = c @ LUMA
        crops.append({'file': 'crop-%d.png' % (i + 1), 'palette': [[code(v), round(s, 3)] for v, s in palette(c, 6)], 'light': round(float((light > .78).mean()), 3), 'rings': rings(light)})
    if crops:
        result['crops'] = crops
    return result


def rings(light):
    """Mean brightness from the centre of the box to its edge, in ten steps."""
    h, w = light.shape
    y, x = np.mgrid[:h, :w]
    r = np.hypot((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1)
    return [int(round(float(light[(r >= i / 10) & (r < (i + 1) / 10)].mean()) * 255)) if ((r >= i / 10) & (r < (i + 1) / 10)).any() else 0 for i in range(10)]


def extent(light, keep):
    """Box that holds the bright part, without the outer 2 percent on each side."""
    on = (light > .5) & keep
    if on.sum() < 8:
        return None
    x, y = np.cumsum(on.sum(0)) / on.sum(), np.cumsum(on.sum(1)) / on.sum()
    return [float(np.searchsorted(x, .02) / len(x)), float(np.searchsorted(y, .02) / len(y)), float((np.searchsorted(x, .98) + 1) / len(x)), float((np.searchsorted(y, .98) + 1) / len(y))]


def specks(light, keep):
    """How many small bright parts, such as sparks and shards, stand apart from the large shapes."""
    h, w = light.shape
    k = max(1, max(h, w) / 260)
    x = resize(np.where(keep, light, 0), max(4, round(w / k)), max(4, round(h / k)))
    on = x > float(np.median(x)) + .16
    return sum(1 for n, *_ in regions(on.astype(float), .5) if 2 <= n <= on.size * .004)


def measure(a, b, keep=None):
    """a: reference, b: shot, same shape. Scores from 0 to 1 and plain hints."""
    keep = np.ones(a.shape[:2], bool) if keep is None else keep
    la, lb = a @ LUMA, b @ LUMA
    small = lambda x: resize(np.where(keep, x, 0), 40, 40)
    p, q = small(la).ravel(), small(lb).ravel()
    p, q = p - p.mean(), q - q.mean()
    layout = max(0., float((p * q).sum() / max(np.sqrt((p * p).sum() * (q * q).sum()), 1e-9)))
    steps = [0, .12, .25, .4, .55, .7, .85, 1.01]
    ha, hb = (np.histogram(x[keep], steps)[0] / keep.sum() for x in (la, lb))
    tones = 1 - float(np.abs(ha - hb).sum()) / 2
    lit = lambda x, l: x[keep & (l > .22)]
    ca, cb = lit(a, la), lit(b, lb)
    color = 0. if not len(ca) or not len(cb) else max(0., 1 - float(np.abs(ca.mean(0) - cb.mean(0)).sum()) / .9)
    hints = []
    wa, wb = float((la[keep] > .78).mean()), float((lb[keep] > .78).mean())
    if wb > wa * 1.35 + .01:
        hints.append('too much bright area')
    elif wa > wb * 1.35 + .01:
        hints.append('too little bright area')
    ea, eb = extent(la, keep), extent(lb, keep)
    if ea and eb:
        for axis, name, low, high in ((0, 'width', 'left', 'right'), (1, 'height', 'up', 'down')):
            sa, sb = ea[axis + 2] - ea[axis], eb[axis + 2] - eb[axis]
            if abs(sb / sa - 1) > .15:
                hints.append('%s of the light is %d%% of the reference' % (name, round(sb / sa * 100)))
            move = (eb[axis] + eb[axis + 2] - ea[axis] - ea[axis + 2]) / 2
            if abs(move) > .05:
                hints.append('light sits %d%% too far %s' % (round(abs(move) * 100), high if move > 0 else low))
    if len(ca) and len(cb):
        d = cb.mean(0) - ca.mean(0)
        names = [n for n, x in zip(('red', 'green', 'blue'), d) if x > .07], [n for n, x in zip(('red', 'green', 'blue'), d) if x < -.07]
        if min(d) > .07:
            hints.append('lit parts are too pale: use less white, more mid tones or a wider glow')
        elif max(d) < -.07:
            hints.append('lit parts are too dark')
        if names[0] and len(names[0]) < 3:
            hints.append('lit parts have too much ' + ' and '.join(names[0]))
        if names[1] and len(names[1]) < 3:
            hints.append('lit parts have too little ' + ' and '.join(names[1]))
    k = max(1, max(la.shape) / 60)
    small = (max(4, round(la.shape[1] / k)), max(4, round(la.shape[0] / k)))
    p, q = resize(np.where(keep, la, 0), *small), resize(np.where(keep, lb, 0), *small)
    lost = regions(((p > .45) & (q < .25)).astype(float), .5)
    if lost and lost[0][0] > .1 * max((p > .45).sum(), 1) and lost[0][0] > 6:
        n, x0, y0, x1, y1 = lost[0]
        across, down = (x0 + x1) / 2 / small[0], (y0 + y1) / 2 / small[1]
        place = ' '.join([x for x in ('top' if down < .36 else 'bottom' if down > .64 else '', 'left' if across < .36 else 'right' if across > .64 else '') if x]) or 'centre'
        hints.append('missing a bright area at the %s, %d%% of the light' % (place, round(n * 100 / (p > .45).sum())))
    na, nb = specks(la, keep), specks(lb, keep)
    if na > 5 and nb < na * .5 or nb > 5 and nb > na * 2:
        hints.append('small bright parts: %d, reference %d' % (nb, na))
    return {'layout': round(layout, 2), 'tones': round(tones, 2), 'color': round(color, 2), 'bright': [round(wa, 3), round(wb, 3)], 'hints': hints}


def compare(image, out, recipe, prefix):
    ref = load(image)
    with open(recipe, encoding='utf-8') as f:
        shots = [s for s in json.load(f)['shots'] if 'ref' in s]
    if not shots:
        raise ValueError('No shot has "ref". Add the box of the reference panel, [x0, y0, x1, y1]')
    result, tiles = {}, []
    for s in shots:
        x0, y0, x1, y1 = s['ref']
        if x0 < 0 or y0 < 0 or x1 > ref.shape[1] or y1 > ref.shape[0]:
            raise ValueError('Shot %s: ref is outside the image %dx%d' % (s['name'], ref.shape[1], ref.shape[0]))
        a = ref[int(y0):int(y1), int(x0):int(x1)]
        h, w = a.shape[:2]
        shot = load(os.path.join(out, prefix + s['name'] + '.png'))
        b = resize(shot, w, h)
        keep = np.ones((h, w), bool)
        for u0, v0, u1, v1 in s.get('ignore', []):  # Characters or text that the effect must not copy.
            keep[max(0, int(v0 - y0)):max(0, int(v1 - y0)), max(0, int(u0 - x0)):max(0, int(u1 - x0))] = False
        if not keep.any():
            raise ValueError('Shot %s: the ignore boxes cover the whole ref box' % s['name'])
        result[s['name']] = measure(a, b, keep)
        k = 430 / h
        tiles.append(np.concatenate([resize(x, max(1, round(w * k)), 430) for x in (a, shot)]))
    gap = np.ones((860, 6, 3))
    sheet = np.concatenate([x for t in tiles for x in (t, gap)][:-1], 1)
    save(os.path.join(out, 'compare.png'), np.clip(sheet, 0, 1))
    return result


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    if args[0] == 'sheet':
        with open(os.path.join(args[1], 'fx.json'), encoding='utf-8') as f:
            tiles = [load(os.path.join(args[1], 'shot-' + s['name'] + '.png')) for s in json.load(f)['shots']]
        n = int(args[3])
        tiles += [np.zeros_like(tiles[0])] * (-len(tiles) % n)
        save(os.path.join(args[2], 'sheet.png'), np.concatenate([np.concatenate(tiles[i:i + n], 1) for i in range(0, len(tiles), n)]))
        answer = {}
    elif args[0] == 'video':
        import bpy
        with open(os.path.join(args[1], 'fx.json'), encoding='utf-8') as f:
            shots = json.load(f)['shots']
        s = bpy.context.scene
        strips = s.sequence_editor_create().strips
        strip = strips.new_image('film', os.path.join(args[1], 'shot-' + shots[0]['name'] + '.png'), 1, 1)
        for q in shots[1:]:
            strip.elements.append('shot-' + q['name'] + '.png')
        strip.frame_final_duration = len(shots)
        s.frame_start, s.frame_end, s.render.fps = 1, len(shots), 30
        s.render.resolution_x, s.render.resolution_y = shots[0]['size']
        s.render.resolution_percentage = 100
        s.view_settings.view_transform = 'Standard'
        im = s.render.image_settings
        im.media_type = 'VIDEO'
        im.file_format = 'FFMPEG'
        s.render.ffmpeg.format, s.render.ffmpeg.codec, s.render.ffmpeg.constant_rate_factor = 'MPEG4', 'H264', 'HIGH'
        s.render.use_file_extension = False
        s.render.filepath = os.path.join(args[2], 'video.mp4')
        bpy.ops.render.render(animation=True)
        answer = {}
    elif args[0] == 'look':
        answer = look(args[1], args[2], [[int(float(x)) for x in b.split(',')] for b in args[3:]])
    else:
        answer = compare(args[1], args[2], args[3], args[4])
    with open(os.path.join(args[2], 'look.json'), 'w', encoding='utf-8') as f:
        json.dump(answer, f)
