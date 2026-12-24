"""Bigger models: scenery, props and free forms. Light is baked in flat tones like in fx_shapes.py, whose list these join."""
import math

import numpy as np

import fx_shapes as s
from fx_shapes import Mesh, TAU, paint, polar, smooth, unit
from fx_textures import cloud

LIGHT = unit(np.array([-.45, .72, .53]))


def tones(pal, names, k, rim=None, edge=None):
    """Flat steps from dark to light, with a narrow soft change between them."""
    c = np.array([s.rgb(pal[n] if n in pal else n) for n in names])
    q = np.clip(k, 0, .9999) * len(names)
    i = q.astype(int)
    up = np.minimum(i + 1, len(names) - 1)
    out = c[i] + (c[up] - c[i]) * smooth(.8, 1, q - i)[..., None]
    if rim is not None:
        out = out + (s.rgb(pal[rim] if rim in pal else rim) - out) * np.clip(edge, 0, 1)[..., None]
    return np.concatenate([out, np.ones(out.shape[:-1] + (1,))], -1)


def lit(m, p, pal, names, u=None, out=None, lift=0., rim=None):
    """A patch of flat cells with baked light. out: a point inside, or None for a surface that faces the viewer."""
    d1, d2 = p[1:, 1:] - p[:-1, :-1], p[:-1, 1:] - p[1:, :-1]
    n = unit(np.cross(d1, d2))
    mid = (p[1:, 1:] + p[:-1, :-1] + p[:-1, 1:] + p[1:, :-1]) / 4
    way = np.array([0, 0, 1.]) if out is None else mid - out
    n = n * np.where((n * way).sum(-1) < 0, -1, 1)[..., None]
    k = .4 + .56 * (n @ LIGHT) + lift
    m.cells(p, tones(pal, names, k, rim, smooth(.35, .95, n[..., 0] - n[..., 1] * .5) * .75), u)


def frames(c):
    """Two sides for every point of a line, turning as little as possible."""
    t = unit(np.gradient(c, axis=0))
    a = np.cross(t[0], [0, 0, 1.] if abs(t[0][2]) < .9 else [0, 1., 0])
    side = []
    for x in t:
        a = unit(a - x * (a @ x))
        side.append(a)
    side = np.array(side)
    return side, np.cross(t, side)


def tube(m, pal, c, r, names, sides=8, u=None, turn=0., rim=None, lift=0., caps=True, flat=1.):
    """Closed tube along the points c with radius r. flat: thickness as a part of the width."""
    c, n = np.asarray(c, float), len(c)
    r = np.broadcast_to(np.asarray(r, float), (n,))
    u = np.linspace(0, 1, n) if u is None else np.broadcast_to(np.asarray(u, float), (n,))
    a, b = frames(c)
    t = np.linspace(0, TAU, sides + 1) + turn
    p = c[:, None] + r[:, None, None] * (a[:, None] * np.cos(t)[None, :, None] + b[:, None] * np.sin(t)[None, :, None] * flat)
    lit(m, p, pal, names, np.broadcast_to(u[:, None], (n, sides + 1)), c[:-1][:, None] * .5 + c[1:][:, None] * .5, lift, rim)
    if caps:
        for i, j in ((0, 1), (-1, -2)):
            if r[i] > 1e-3:
                way = unit(c[i] - c[j])
                m.poly(p[i, :-1], tones(pal, names, np.array(.5 + .5 * way @ LIGHT + lift)), u[i])


def block(m, pal, a, b, wide, thick, names, u=0., bevel=.18, lift=0., rim=None):
    """Bar from a to b with cut edges. wide lies across, thick to the viewer."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = unit(b - a)
    z = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([0, 1., 0])
    x = unit(np.cross(z, d))
    z = np.cross(d, x)
    w, h, e = wide / 2, thick / 2, min(wide, thick) * bevel
    ring = np.array([[-w, -h + e], [-w, h - e], [-w + e, h], [w - e, h], [w, h - e], [w, -h + e], [w - e, -h], [-w + e, -h], [-w, -h + e]])
    long = np.linalg.norm(b - a)
    rows = [(0., .86), (min(e / long, .3), 1.), (1 - min(e / long, .3), 1.), (1., .86)]
    p = np.stack([a + d * long * t + (x * ring[:, :1] + z * ring[:, 1:]) * k for t, k in rows])
    lit(m, p, pal, names, u, (a + b) / 2, lift, rim)
    for i in (0, -1):
        m.poly(p[i, :-1], tones(pal, names, np.array(.5 + .5 * (d if i else -d) @ LIGHT + lift)), u)


def turned(m, pal, rows, names, sides=24, u=None, at=(0, 0, 0), lift=0., rim=None, wave=0., waves=0):
    """Rows of (radius, height) turned about y."""
    q = np.asarray(rows, float)
    t = np.linspace(0, TAU, sides + 1)
    r = np.maximum(q[:, :1], 1e-4) * (1 + wave * np.cos(t * waves))
    p = np.stack([r * np.sin(t), np.broadcast_to(q[:, 1:2], r.shape), r * np.cos(t)], -1) + np.asarray(at, float)
    centre = np.stack([np.zeros(len(q) - 1), (q[1:, 1] + q[:-1, 1]) / 2, np.zeros(len(q) - 1)], -1)[:, None] + np.asarray(at, float)
    g = np.linspace(0, 1, len(q)) if u is None else np.broadcast_to(np.asarray(u, float), (len(q),))
    # Where the profile goes sideways, up or down decides the side that is seen.
    d1, d2 = p[1:, 1:] - p[:-1, :-1], p[:-1, 1:] - p[1:, :-1]
    n = unit(np.cross(d1, d2))
    if (n * ((p[1:, 1:] + p[:-1, :-1]) / 2 - centre)).sum() < 0:
        n = -n
    k = .5 + .5 * (n @ LIGHT) + lift
    m.cells(p, tones(pal, names, k, rim, smooth(.35, .95, n[..., 0] - n[..., 1] * .5) * .75), np.broadcast_to(g[:, None], p.shape[:2]))


def disc_line(m, pal, r, width, color, alpha=1., z=0., n=72, a0=0., a1=TAU, u=None):
    """A thin ring, or a part of one, in the plane that faces the viewer."""
    t = np.linspace(a0, a1, max(3, int(n * abs(a1 - a0) / TAU) + 1))
    p = polar(np.array([r - width / 2, r + width / 2])[None], t[:, None], z)
    m.cells(p, paint(pal, color, alpha), np.broadcast_to((np.linspace(0, 1, len(t)) if u is None else np.full(len(t), u))[:, None], (len(t), 2)))


def stroke(m, a, b, w0, w1, color, z=0., u=0.):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = unit(b - a)
    q = np.array([-d[1], d[0]])
    m.poly(np.array([[*(a - q * w0 / 2), z], [*(b - q * w1 / 2), z], [*(b + q * w1 / 2), z], [*(a + q * w0 / 2), z]]), color, u)


def glint(m, pal, at, size, names, z=0., thin=.09, points=4, turn=0., long=(1., .62)):
    """Pointed star with hollow sides, one tone inside the other."""
    for i, name in enumerate(names):
        k = 1 - i * .3
        t = np.arange(points * 2) / (points * 2) * TAU + turn
        r = np.where(np.arange(points * 2) % 2 == 0, np.where(np.arange(points * 2) % 4 == 0, long[0], long[1]) if points % 2 == 0 else 1., thin * (1 + i * .1)) * size * (k if i else 1)
        tip = polar(r, t, 0)
        heart = np.array([0, 0, 0.])
        for j in range(0, points * 2, 2):
            a, b, c = tip[j - 1], tip[j], tip[(j + 1) % (points * 2)]
            bend = [a * .55 + b * .45 * .55, c * .55 + b * .45 * .55]
            m.poly(np.stack([heart, a, bend[0], b, bend[1], c]) + [*at, z + i * .004], paint(pal, name))


# --- scenery ----------------------------------------------------------------

def sky(pal, stars=260, clouds=.6, horizon=.3, bands=5, seed=1):
    """A whole sky seen from inside, radius 1, for a place of its own: use anchor feet, scale 60. stars: how many. clouds: 0 to 1. horizon: height of the light at the edge, 0 for none. Wipe opens it from the horizon up."""
    m, rng = Mesh(), np.random.default_rng(seed)
    e = np.radians(np.concatenate([[-24, -10, -3, -.4], np.linspace(0, 90, 27) ** 1.12 * 90 / 90 ** 1.12]))
    a = np.linspace(0, TAU, 97)
    E, A = np.meshgrid(e, a, indexing='ij')
    h = np.clip(np.sin(E), 0, 1)
    c = s.ramp(pal, h, ['glow', 'deep', 'background', 'background'], [0, .12, .5, 1])
    q, v = A / TAU, E / math.pi * 1.6
    warp = cloud(q, v, 5, 4, seed + 40, 3) - .5
    f = cloud(q + warp * .12, v * 1.7 + warp * .3, 6, 5, seed + 50, 4)
    for i, (name, low) in enumerate((('blue', .5), ('sky', .585), ('cyan', .66))):
        k = np.floor(smooth(low, low + .13, f) * bands) / max(bands, 1) * clouds * (.6 - .1 * i) * smooth(.02, .3, h)
        c = c + (s.rgb(pal[name]) - c) * k[..., None]
    if horizon > 0:
        wave = 1 + .5 * (cloud(q, v * 0 + .5, 9, 2, seed + 60, 3) - .5)
        for name, tall, power in (('blue', 1., .85), ('sky', .5, .9), ('pale', .16, .95)):
            k = smooth(1, 0, h / (horizon * tall * wave)) * power
            c = c + (s.rgb(pal[name]) - c) * k[..., None]
    c = np.where((E < 0)[..., None], s.rgb(pal['floor']) * .55, c)
    u = np.broadcast_to(np.linspace(0, 1, len(e))[:, None], E.shape)
    p = np.stack([np.cos(E) * np.cos(A), np.sin(E), np.cos(E) * np.sin(A)], -1)
    m.grid(p, np.concatenate([c, np.ones(c.shape[:-1] + (1,))], -1), u)
    for i in range(stars):
        t, y = rng.uniform(0, TAU), rng.uniform(.06, 1) ** .8
        d = np.array([math.sqrt(1 - y * y) * math.cos(t), y, math.sqrt(1 - y * y) * math.sin(t)])
        x = unit(np.cross([0, 1, 0], d) + [1e-6, 0, 0])
        up = np.cross(d, x)
        big = i % 13 == 0
        r = rng.uniform(.007, .013) if big else rng.uniform(.0012, .0034)
        ring = [(x * math.cos(b) + up * math.sin(b)) * r * (1 if j % 2 == 0 or not big else .17) for j, b in enumerate(np.arange(8 if big else 4) / (8 if big else 4) * TAU)]
        m.poly(d * .985 + np.array(ring), paint(pal, 'white' if big or i % 3 == 0 else ('pale' if i % 3 == 1 else 'cyan')), math.asin(y) / math.pi * 2)
    return m


def ground(pal, lines=1., shine=.6, rays=24, seed=1):
    """Dark floor of a place of its own, radius 1: anchor feet, pos y 0.01, the scale of the sky. lines: strength of the drawing on it. shine: light in the middle. Wipe opens it from the middle."""
    m = Mesh()
    r = np.concatenate([[0, .004, .012, .024, .04], np.linspace(.06, 1, 26) ** 1.4])
    a = np.linspace(0, TAU, 97)
    R, A = np.meshgrid(r, a, indexing='ij')
    x, z = R * np.cos(A), R * np.sin(A)
    c = s.ramp(pal, R, ['floor', 'floor', 'background', 'deep'], [0, .1, .5, 1])
    for name, far, k in (('deep', .16, .8), ('blue', .07, .6)):
        c = c + (s.rgb(pal[name]) - c) * (np.exp(-(R / far) ** 2) * k * shine)[..., None]
    m.grid(np.stack([x, 0 * x, z], -1), np.concatenate([c, np.ones(R.shape + (1,))], -1), R)

    def lay(p, y):
        return np.stack([p[..., 0], np.full(p.shape[:-1], y), p[..., 1]], -1)
    if lines > 0:
        for i, q in enumerate((.018, .02, .034, .056, .0575, .09, .14, .143, .22, .34)):
            w, t = q * (.02 if i % 3 else .045), np.linspace(0, TAU, 97)
            tone = np.array([*(s.rgb(pal['glow']) * .6 + s.rgb(pal['blue']) * .4) * min(lines, 1), 1.])
            m.cells(lay(polar(np.array([q - w / 2, q + w / 2])[None], t[:, None]), .0004), tone, np.full((97, 2), q))
        for i in range(rays):
            t, d = i / rays * TAU, .0028 if i % 6 else .006
            for q0, q1 in ((.034, .056), (.0575, .09), (.143, .34)):
                if q0 > .1 and i % 2:
                    continue
                p = polar(np.array([[q0, q0], [q1, q1]]), t + np.array([[-d, d], [-d, d]]) * (.3 if q0 > .1 else 1))
                m.cells(lay(p, .0006), paint(pal, 'gap'), np.array([[q0, q0], [q1, q1]]))
    return m


# --- props ------------------------------------------------------------------

def gear(pal, teeth=18, hole=.2, spokes=6, thick=.16, rings=2):
    """Clock wheel that faces the viewer, with real depth. teeth and spokes: how many. hole: size of the middle. rings: carved lines."""
    m, names = Mesh(), ['crack', 'bandDark', 'mid', 'band', 'bandLight', 'bandPale']
    pal = {**pal, 'mid': '#%02x%02x%02x' % tuple(int(x * 255) for x in (s.rgb(pal['bandDark']) + s.rgb(pal['band'])) / 2)}
    teeth, h = max(teeth, 5), thick / 2
    f = np.array([0, .1, .24, .5, .6, .76]) if teeth < 60 else np.array([0, .24, .5, .76])
    t = np.append(((np.arange(teeth)[:, None] + f) / teeth).ravel(), 1.) * TAU
    out = np.append(np.tile([.86, .88, 1., 1., .88, .86] if len(f) == 6 else [.86, 1., 1., .86], teeth), .86)

    def ring(rows):  # (radius or part of the way to the teeth, height)
        p = np.stack([np.stack([r * np.cos(t), r * np.sin(t), np.broadcast_to(z, t.shape)], -1) for r, z in rows])
        for q in range(len(rows) - 1):
            g = p[q:q + 2]
            d = unit(np.cross(g[1, 1:] - g[0, :-1], g[0, 1:] - g[1, :-1]))
            side = 1 if q >= 0 else 1
            n = d * np.where(d[:, 2:] * side < -.02, -1, 1) if abs(rows[q][1] - rows[q + 1][1]) < h * 1.2 else d * np.where((d[:, :2] * (g[0, :-1, :2] * (1 if np.mean(rows[q][0]) > .5 else -1))).sum(-1) < 0, -1, 1)[:, None]
            deep = rows[q][1] < h * .72 and rows[q + 1][1] < h * .72 and abs(rows[q][1] - rows[q + 1][1]) < h
            m.cells(g, tones(pal, names, (.28 + .62 * n @ LIGHT) * (.3 if deep else 1), 'pale', np.full(len(n), .55 if 0 < rows[q][1] - rows[q + 1][1] < h * .3 else 0.))[None], np.broadcast_to(t / TAU, (2, len(t))))
    inner = .62
    face = [(np.full(t.shape, inner), -h), (np.full(t.shape, inner), h * .82), (np.full(t.shape, inner + .025), h)]
    for i in range(rings):
        r0 = inner + .06 + i * .1
        if r0 < .8:
            face += [(np.full(t.shape, r0), h), (np.full(t.shape, r0 + .012), h * .6), (np.full(t.shape, r0 + .034), h * .6), (np.full(t.shape, r0 + .046), h)]
    face += [(out - .025, h), (out, h * .8), (out, -h)]
    ring(face)
    hub = min(max(hole, .06), .4)
    ring([(np.full(t.shape, r), z) for r, z in ((hub, -h), (hub, h * 1.2), (hub + .02, h * 1.35), (hub + .07, h * 1.35), (hub + .085, h * 1.05), (hub + .13, h * 1.05), (hub + .15, h * .8), (hub + .15, -h))])
    for i in range(spokes):
        d = np.array([math.cos(i / spokes * TAU + .2), math.sin(i / spokes * TAU + .2), 0])
        block(m, pal, d * (hub + .12), d * (inner + .02), .085, thick * .8, names, i / spokes, .3)
        block(m, pal, d * (hub + .2) + [0, 0, h * .7], d * (inner - .06) + [0, 0, h * .7], .02, h * .5, names, i / spokes, .3, .18)
        e = np.array([math.cos((i + .5) / spokes * TAU + .2), math.sin((i + .5) / spokes * TAU + .2), 0])
        turned_bolt(m, pal, e * .665 if rings < 1 else e * (hub + .1), .022, h * 1.15, names, (i + .5) / spokes)
    return m


def turned_bolt(m, pal, at, r, z, names, u):
    q = [polar(np.full(8, k), np.arange(8) / 8 * TAU, 0) + at * [1, 1, 0] + [0, 0, h] for k, h in ((r, z), (r * .6, z + r * .5))]
    ring = np.stack([np.concatenate([x, x[:1]]) for x in q])
    lit(m, ring, pal, names, u, at * [1, 1, 0] + [0, 0, z - r])
    m.poly(q[1], tones(pal, names, np.array(.9)), u)


NUMERALS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']


def dial(pal, hour=300., minute=60., plate=False, hands=True, marks=60):
    """Face of a clock drawn with light: roman numbers, marks and two hands. hour and minute: degrees from the top, to the right. hands False leaves them out, so they can turn as a piece of their own. plate: dark glass behind."""
    m = Mesh()
    if plate:
        for r0, r1, name in ((0, .66, 'background'), (.66, .97, 'crack'), (.97, 1.02, 'bandDark')):
            t = np.linspace(0, TAU, 73)
            m.cells(polar(np.array([r0, r1])[None], t[:, None], -.03), paint(pal, name), np.broadcast_to((t / TAU)[:, None], (73, 2)))
    for r, w, name, alpha in ((1., .022, 'cyan', 1), (.965, .006, 'blue', .9), (.68, .012, 'sky', 1), (.655, .004, 'blue', .8), (.33, .006, 'blue', .8), (.3, .014, 'sky', .9), (.08, .02, 'cyan', 1)):
        disc_line(m, pal, r, w, name, alpha)
    for i in range(marks):
        t, five = math.pi / 2 - i / max(marks, 1) * TAU, i * 12 % max(marks, 1) == 0
        d = np.array([math.cos(t), math.sin(t)])
        stroke(m, d * (.915 if five else .935), d * .957, .016 if five else .006, .016 if five else .006, paint(pal, 'pale' if five else 'sky'), .002, i / marks)
    for i, text in enumerate(NUMERALS):
        t = math.pi / 2 - i / 12 * TAU
        up, x = np.array([math.cos(t), math.sin(t)]), np.array([math.sin(t), -math.cos(t)])
        wide = [{'I': .036, 'V': .085, 'X': .085}[q] for q in text]
        at = -sum(wide) / 2
        h, mid = .075, up * .795
        for q, w in zip(text, wide):
            a, b = mid + x * (at + .012), mid + x * (at + w - .012)
            c = mid + x * (at + w / 2)
            lines = {'I': [(c + up * h, c - up * h, .018)], 'V': [(a + up * h, c - up * h, .02), (b + up * h, c - up * h, .008)], 'X': [(a + up * h, b - up * h, .02), (b + up * h, a - up * h, .008)]}[q]
            for p0, p1, thick in lines:
                stroke(m, p0, p1, thick, thick, paint(pal, 'white'), .004, i / 12)
            for e in (1, -1):  # The small feet of the letters.
                stroke(m, c + up * h * e - x * (w * .42), c + up * h * e + x * (w * .42), .007, .007, paint(pal, 'pale'), .004, i / 12)
            at += w
    for k in range(12):
        t = k / 12 * TAU
        d, q = np.array([math.cos(t), math.sin(t)]), np.array([-math.sin(t), math.cos(t)])
        m.poly(np.array([[*(d * .36), 0], [*(d * .46 + q * .035), 0], [*(d * .62), 0], [*(d * .46 - q * .035), 0]]), paint(pal, 'blue', .55), k / 12)
    if hands:
        for deg, long, w, z in ((hour, .5, .075, .01), (minute, .82, .055, .016)):
            t = math.radians(90 - deg)
            d, q = np.array([math.cos(t), math.sin(t), 0]), np.array([-math.sin(t), math.cos(t), 0])
            for side, name in ((1, 'cyan'), (-1, 'white')):
                m.poly(np.array([[0, 0, z], d * long * .12 + q * w * .25 * side + [0, 0, z], d * long * .55 + q * w * .12 * side + [0, 0, z], d * long * .68 + q * w * .6 * side + [0, 0, z], d * long * .8 + q * w * .12 * side + [0, 0, z], d * long + [0, 0, z]]), paint(pal, name), .5)
            m.poly(np.array([-d * long * .2 + [0, 0, z], q * w * .4 + [0, 0, z], -q * w * .4 + [0, 0, z]]), paint(pal, 'pale'), .5)
    return m


def leaf(m, pal, base, along, side, up, long, wide, names, u0=0., u1=1., cup=.25, curl=.3, vein=None, edge=None, point=1.3, rows=9, cross=6, peak=.45, back=None):
    """Petal or feather: a curved blade from base along its length, with veins and a light edge."""
    t, x = np.linspace(0, 1, rows), np.linspace(-1, 1, cross + 1)
    w = np.sin(np.pi * t ** (math.log(.5) / math.log(peak))) ** .75 * (1 - t ** 6) + .16 * (1 - t) ** 3
    w[-1] = 0.
    if point:
        w = w * (1 - .35 * t ** 3 * point * .5)
    p = np.asarray(base) + along * (t * long)[:, None, None] * (1 - curl * .15 * t[:, None, None]) + side * (w[:, None] * x * wide / 2)[..., None] + up * ((curl * t[:, None] ** 2 * long) + cup * wide * x ** 2 * w[:, None])[..., None]
    tm, xm = (t[:-1] + t[1:]) / 2, (x[:-1] + x[1:]) / 2
    n = unit(np.cross(p[1:, 1:] - p[:-1, :-1], p[:-1, 1:] - p[1:, :-1]))
    n = n * np.where(n[..., 2:] < 0, -1, 1)
    k = .3 + .3 * (n @ LIGHT) + .42 * tm[:, None] ** 1.3
    c = tones(pal, names, k)
    if edge:
        c[:, [0, -1]] = c[:, [0, -1]] * .25 + paint(pal, edge) * .75
        c[-1] = paint(pal, edge)
    m.cells(p, c, np.broadcast_to((u0 + (u1 - u0) * t)[:, None], p.shape[:2]))
    if vein:
        q = p[:, cross // 2] * .5 + p[:, (cross + 1) // 2] * .5
        lift = up * .004 + np.array([0, 0, .003])
        half = side * (np.linspace(.03, .006, rows) * wide)[:, None]
        m.cells(np.stack([q - half + lift, q + half + lift], 1)[:-1], paint(pal, vein), np.broadcast_to((u0 + (u1 - u0) * t)[:-1, None], (rows - 1, 2)))


def lotus(pal, count=9, rings=4, open=.75, heart=True, seed=1):
    """Flower with rings of petals, height near 0.8, standing on the floor. open: 0 a bud, 1 flat. For opening, use pieces with different open, or scale."""
    m, rng = Mesh(), np.random.default_rng(seed)
    y = np.array([0, 1., 0])
    for j in range(rings):
        k = j / max(rings - 1, 1)
        for i in range(count):
            t = (i + .5 * (j % 2)) / count * TAU + rng.uniform(-.04, .04)
            out = np.array([math.cos(t), 0, math.sin(t)])
            lean = math.radians(8 + (80 - 62 * k) * min(max(open, 0), 1.1)) * rng.uniform(.95, 1.05)
            d = out * math.sin(lean) + y * math.cos(lean)
            up = y * math.sin(lean) - out * math.cos(lean)
            long = (1 - .3 * k) * rng.uniform(.93, 1.05)
            leaf(m, pal, out * (.07 + .05 * (1 - k)) + y * .04 * (1 + k), d, np.cross(d, up), up, long, .42 + .06 * (1 - k), ['deep', 'glow', 'blue', 'sky', 'cyan'], cup=.3, curl=.2, vein='pale', edge='pale', peak=.55)
    if heart:
        turned(m, pal, [(0, .3), (.07, .29), (.1, .22), (.07, .1), (.03, .03)], ['cyan', 'pale', 'white'], 14, 0.)
        for i in range(16):
            t = i / 16 * TAU
            d = np.array([math.cos(t) * .16, .3 + .03 * (i % 2), math.sin(t) * .16])
            tube(m, pal, np.stack([d * [.5, .55, .5], d * [.9, .85, .9], d]), [.006, .006, .014], ['cyan', 'pale', 'white'], 4, .2)
    return m


def wing(pal, fold=0., energy=False, layers=3, long=1., seed=1):
    """One wing, root at the origin, open to +x and up. Mirror the other with a negative x in scale. fold: 0 open, 1 closed. energy: feathers of light with gaps. On a character: anchor chest with hold."""
    m, rng = Mesh(), np.random.default_rng(seed)
    close = 1 - .75 * min(max(fold, 0), 1)
    bone = np.array([[0, 0, 0], [.13, .16, -.02], [.3, .27, -.03], [.44, .4, -.02], [.55, .43, 0]]) * [close * .5 + .5, 1, 1]
    q = np.linspace(0, 4, 40)
    bone = np.stack([np.interp(q, np.arange(5), bone[:, i]) for i in range(3)], -1)
    bone[1:-1] = (bone[:-2] + bone[1:-1] * 2 + bone[2:]) / 4
    names = ['deep', 'blue', 'sky', 'cyan', 'pale'] if energy else ['bandDark', 'band', 'bandLight', 'bandPale', 'pale']
    for layer, (n, size, w, z) in enumerate(((17, .74, .115, 0.), (14, .44, .1, .03), (12, .24, .085, .055))[:max(1, min(layers, 3))]):
        for i in range(n):
            t = i / (n - 1)
            at = bone[int(round((.1 + .9 * t) * 39))]
            deg = -100 + 158 * t ** 1.25 * close + rng.uniform(-3, 3)
            d = np.array([math.cos(math.radians(deg)), math.sin(math.radians(deg)), -.08])
            d = unit(d)
            up = unit(np.array([0, 0, 1.]) - d * d[2])
            size_here = size * long * (.5 + .62 * math.sin(min(t * 1.15, 1) * math.pi / 2)) * rng.uniform(.93, 1.05)
            leaf(m, pal, at + [0, 0, z + i * .0035], d, np.cross(up, d), up, size_here, w * (.62 if energy else 1.) * (1.15 - .25 * t), names, t * .3, .3 + .7 * t + .0, cup=.14, curl=-.05, vein='white' if energy else 'band', edge='white' if energy else 'pale', peak=.62, cross=4, rows=8)
    tube(m, pal, bone[::3] + [0, 0, .07], np.linspace(.05, .016, len(bone[::3])), names[1:], 7, np.linspace(0, 1, len(bone[::3])), rim='pale')
    return m


def galaxy(pal, arms=2, turns=1.6, stars=150, soft=.5, seed=1):
    """Spiral of stars, flat, facing the viewer. Lean it with rot and turn it with spin. arms: how many. turns: how far they wind. soft: light between the arms."""
    m, rng = Mesh(), np.random.default_rng(seed)
    r, a = np.concatenate([[0], np.linspace(.03, 1, 44)]), np.linspace(0, TAU, 121)
    R, A = np.meshgrid(r, a, indexing='ij')
    phase = A * arms - np.log(R + .06) * turns * 2.6 * arms * .5
    q = A / TAU
    grain = cloud(q, R, 10, 7, seed + 5, 4) - .5
    arm = (.5 + .5 * np.cos(phase + grain * 1.5)) ** 1.9
    fall = smooth(1., .25, R)
    d = arm * fall * (1.05 + grain * 1.2) + soft * .22 * smooth(.8, 0, R) + np.exp(-(R / .13) ** 2) * 1.5
    dust = smooth(.1, .0, np.abs(((phase + grain * 2 + 1.1) % TAU) / TAU - .5)) * smooth(.08, .2, R)
    d = d * (1 - .55 * dust)
    c = s.ramp(pal, d, ['deep', 'glow', 'blue', 'sky', 'cyan', 'pale', 'white'], [0, .16, .34, .55, .78, 1., 1.3])
    al = np.clip(smooth(.03, .42, d), 0, 1) * smooth(1, .86, R)
    m.grid(polar(R, A), np.concatenate([c, al[..., None]], -1), R)
    for i in range(stars):
        k = rng.random() ** .7
        t = (rng.integers(0, max(arms, 1)) * TAU + np.log(k + .06) * turns * 2.6 * arms * .5) / max(arms, 1) + rng.normal(0, .3)
        at, big = polar(k * .98, t, rng.uniform(-.03, .05)), i % 11 == 0
        w = rng.uniform(.018, .032) if big else rng.uniform(.004, .009)
        if big:
            glint(m, pal, at[:2], w, ['pale', 'white'], .02, .14)
        else:
            m.poly(at + polar(np.full(4, w), np.arange(4) / 4 * TAU), paint(pal, ['white', 'pale', 'cyan'][i % 3]), k)
    return m


def hole(pal, disk=2.3, tilt=14., core=.36, streaks=1., glow=.5, seed=1):
    """Black hole with its burning disk and the light bent over it. Use face camera. disk: reach of the disk, in sizes of the black. tilt: 0 seen from the side, 60 from above. Radius of the whole near 1."""
    m = Mesh()
    lean = math.sin(math.radians(min(max(tilt, 2), 80)))
    far = core * max(disk, 1.3)
    k = 1 / max(far, core * 1.5) * .98
    core, far = core * k, far * k
    t = np.linspace(0, TAU, 145)

    def burn(r0, r1, a, squash, z, names, stops, power=1., fade=1.):
        x = np.linspace(0, 1, 15)
        X, A = np.meshgrid(x, a, indexing='ij')
        R = r0 + (r1 - r0) * X
        n = cloud(A / TAU + X * .15, X, 7, 6, seed + 9, 4)
        fine = cloud(A / TAU + X * .1, X, 3, 16, seed + 19, 2)
        side = 1 + .28 * np.cos(A - math.pi)  # One side comes toward the eye and is brighter.
        v = np.clip((1 - X) ** .8 * side * power + ((n - .5) * .9 + (fine - .5) * .8) * streaks * smooth(0, .15, X), 0, 1)
        v = (np.floor(v * 7) + smooth(.6, 1, v * 7 % 1)) / 7
        al = smooth(0, .2, v) * smooth(1, .72, X) * fade
        p = np.stack([R * np.cos(A), R * np.sin(A) * squash, np.broadcast_to(z, R.shape) if z else -np.sin(A) * .05], -1)
        m.grid(p, np.concatenate([s.ramp(pal, v, names, stops), al[..., None]], -1), np.broadcast_to(a / TAU, R.shape))
    hues, stops = ['deep', 'glow', 'blue', 'sky', 'cyan', 'pale', 'white'], [.05, .2, .36, .52, .68, .84, 1]
    if glow > 0:
        x = np.linspace(0, 1, 10)
        c = np.stack([paint(pal, 'glow', glow * .8 * (1 - q) ** 2) for q in x])
        m.grid(polar((core + (1 - core) * x)[:, None], t[None], -.06), np.broadcast_to(c[:, None], (10, 145, 4)), np.broadcast_to(t / TAU, (10, 145)))
    burn(core * 1.05, far, t[:73], lean, 0, hues, stops)
    burn(core * .98, core * 1.62, t[:73] + 0, 1.06, -.03, hues, stops, 1.05)
    burn(core * .98, core * 1.3, t[72:], 1., -.03, hues, stops, .75, .8)
    m.cells(polar(np.array([0, core])[None], t[:, None], 0), paint(pal, 'crack') * [.15, .15, .15, 1], np.broadcast_to((t / TAU)[:, None], (145, 2)))
    disc_line(m, pal, core * 1.015, core * .05, 'white', 1, .01, 144)
    burn(core * 1.05, far, t[72:], lean, 0, hues, stops, 1.1)
    return m


def curtain(pal, folds=3., rays=40, wave=.18, hem=.12, power=1., seed=1):
    """Northern light: a hanging sheet 1 wide and 1 high, bright at its lower hem. folds: how many bends. rays: light lines. Wipe draws it sideways. A flow with wisps makes it breathe."""
    m = Mesh()
    x, y = np.linspace(0, 1, 121), np.concatenate([[0, .02], np.linspace(hem * .5, 1, 14)])
    X, Y = np.meshgrid(x, y, indexing='ij')
    z = wave * (np.sin(X * TAU * folds * .5 + seed) + .45 * np.sin(X * TAU * folds * 1.3 + seed * 2.1)) * (1 - .25 * Y)
    n = cloud(X, X * 0 + .3, max(int(rays), 2), 2, seed + 3, 2)
    big = cloud(X, X * 0 + .7, 5, 2, seed + 13, 3)
    tall = .35 + .75 * big
    v = np.clip((.4 + 1.1 * (n - .35)) * (.55 + .8 * big), 0, 1.2)
    c = s.ramp(pal, np.clip(Y / tall + .25 * (1 - v), 0, 1), ['white', 'pale', 'cyan', 'sky', 'blue', 'deep'], [0, .08, .22, .45, .72, 1])
    al = np.clip(v * smooth(1, .1, Y / tall) * 1.25 * power, 0, 1) * smooth(0, .03, Y + .01) * smooth(0, .06, X) * smooth(1, .94, X)
    p = np.stack([X - .5, Y - .5 + .03 * np.sin(X * TAU * folds * .8), z], -1)
    m.grid(p, np.concatenate([c, al[..., None]], -1), X)
    return m


def dome(pal, cells=16, lines=.02, rim=.5, broken=.15, seed=1):
    """Half ball of energy standing on the floor, radius 1, seen from outside or inside. cells: hexagons around, 0 for none. lines: their width. rim: light at the foot. broken: missing cells. Wipe raises it."""
    m, rng = Mesh(), np.random.default_rng(seed)
    e, a = np.radians(np.concatenate([[0, 2, 5, 10, 18], np.linspace(28, 90, 9)])), np.linspace(0, TAU, 73)
    E, A = np.meshgrid(e, a, indexing='ij')

    def at(E, A, r=1.):
        E, A = np.broadcast_arrays(E, A)
        return np.stack([r * np.cos(E) * np.cos(A), r * np.sin(E), r * np.cos(E) * np.sin(A)], -1)
    h = np.sin(E)
    al = .1 + rim * np.exp(-h * 9) + .16 * smooth(.75, 1, h)
    m.grid(at(E, A), np.concatenate([s.ramp(pal, h, ['pale', 'cyan', 'sky', 'blue', 'sky'], [0, .06, .2, .7, 1]), np.clip(al, 0, 1)[..., None]], -1), E / math.pi * 2)
    t = np.linspace(0, TAU, 97)
    for q, w, name in ((.6, 1.4, 'white'), (4.5, .5, 'cyan')):
        E2 = np.radians(np.array([q - w, q + w]).clip(0))
        m.cells(at(E2[None], t[:, None], 1.004), paint(pal, name), np.full((97, 2), q / 90))
    if cells >= 3:
        step = TAU / cells
        row, y = 0, 9.
        size = math.degrees(step) * .62
        while y < 74:
            for i in range(cells):
                if rng.random() < broken:
                    continue
                mid = (i + .5 * (row % 2)) * step
                b = np.arange(7) / 6 * TAU + math.pi / 6
                q = np.stack([np.radians(np.maximum(y + size * np.sin(b) * .94, 1)), mid + step * .54 * np.cos(b)], -1)
                tone = ['cyan', 'pale', 'sky'][rng.integers(0, 3)]
                k = 1 - lines * 6
                centre = np.array([math.radians(y), mid])
                small = centre + (q - centre) * k
                m.cells(np.stack([at(q[:, 0], q[:, 1], 1.006), at(small[:, 0], small[:, 1], 1.006)], 1), paint(pal, tone, .95), np.full((7, 2), y / 90))
                if rng.random() < .22:
                    m.poly(at(small[:-1, 0], small[:-1, 1], 1.003), paint(pal, 'sky', .3), y / 90)
            row, y = row + 1, y + size * 1.42
    return m


def blade(pal, curve=.35, width=.085, guard=1, grip=.24, notch=0, light=True):
    """Sword along x, its handle at the origin and its point at x = 1. curve: 0 straight, 1 very bent. guard: 0 none, 1 round, 2 cross, 3 wings. notch: teeth on the back. light: glowing edge. In a hand: hold with anchor handR."""
    m = Mesh()
    x = np.concatenate([np.linspace(0, .8, 17), [.86, .91, .95, .98, 1.]])
    start = grip * .5
    line = np.stack([start + (1 - start) * x, curve * .3 * x ** 2 * 1., 0 * x], -1)
    w = width * np.interp(x, [0, .05, .6, .86, .95, 1], [.95, 1., .9, .82, .45, 0]) * (1.25 if curve < .1 else 1)
    side = np.stack([-np.gradient(line[:, 1]), np.gradient(line[:, 0]), 0 * x], -1)
    side = unit(side)
    back = -.5 + 0 * x
    for i in range(notch):
        j = 3 + i * 3
        if j < 15:
            back[j] = -.78
    if curve < .1:  # Two edges.
        prof = [(-.5, 0.), (-.36, .16), (-.07, .3), (.07, .3), (.36, .16), (.5, 0.)]
    else:
        prof = [(-.5, .0), (-.42, .22), (-.06, .3), (.18, .2), (.42, .07), (.5, 0.)]
    for z in (1, -1):
        rows = np.stack([line + side * ((back if j == 0 else 0 * x + q) * w)[:, None] + np.array([0, 0, 1.]) * (z * d * w)[:, None] for j, (q, d) in enumerate(prof)], 1)
        n = len(x) - 1
        shine = (np.linspace(0, 1, n) * 3.1 % 1 > .72)[:, None]
        base = [paint(pal, q) for q in (['bandLight', 'bandDark', 'crack', 'band', 'white'] if curve >= .1 else ['pale', 'band', 'crack', 'bandDark', 'pale'])]
        c = np.stack([np.where(shine & (j in (1, 3)), paint(pal, 'bandPale'), np.broadcast_to(b, (n, 4))) for j, b in enumerate(base)], 1)
        if light:
            c[:, 4] = paint(pal, 'white')
            c[:, 3] = c[:, 3] * .55 + paint(pal, 'cyan') * .45
            if curve < .1:
                c[:, 0] = paint(pal, 'white')
                c[:, 1] = c[:, 1] * .55 + paint(pal, 'cyan') * .45
        m.cells(rows, c, np.broadcast_to(.25 + .75 * x[:, None], rows.shape[:2]))
    metal, cloth = ['bandDark', 'band', 'bandLight', 'bandPale'], ['crack', 'rockDark', 'rockLit']
    g = np.linspace(-grip * .5, grip * .46, 14)
    c = np.stack([g, curve * .06 * (g / grip) ** 2, 0 * g], -1)
    tube(m, pal, c, .021 + .0045 * (np.arange(14) % 2), cloth, 8, .1, flat=.8)
    for i in range(1, 13, 2):
        m.poly(np.array([c[i] + [-.007, 0, .021], c[i] + [0, .009, .023], c[i] + [.007, 0, .021], c[i] + [0, -.009, .023]]), paint(pal, 'sky'), .1)
    tube(m, pal, np.stack([c[0] + [-.035, 0, 0], c[0] + [-.02, 0, 0], c[0] + [.004, 0, 0]]), [.014, .031, .026], metal, 8, 0., rim='pale')
    e = np.array([start - .012, 0, 0])
    tube(m, pal, np.stack([e, e + [.05, .002, 0]]), [.03, .024], metal, 8, .2, rim='pale')
    if guard == 1:
        tube(m, pal, np.stack([e + [-.012, 0, 0], e + [-.007, 0, 0], e + [.007, 0, 0], e + [.012, 0, 0]]), [.062, .075, .075, .062], metal, 16, .2, rim='pale')
    elif guard >= 2:
        for z in (1, -1):
            tip = [.05, .15 * z, 0] if guard == 3 else [.0, .13 * z, 0]
            tube(m, pal, np.stack([e, e + [0, .05 * z, 0], e + np.array(tip) * [.4, .75, 1], e + tip]), [.026, .024, .018, .004 if guard == 3 else .014], metal, 6, .2, rim='pale')
    return m


def hourglass(pal, sand=.5, frame=3, tall=1., glass=True):
    """Hourglass standing on the floor, height 1. sand: how much is still above, 0 to 1. frame: posts."""
    m, metal = Mesh(), ['crack', 'bandDark', 'band', 'bandLight', 'bandPale']
    for y, d in ((0, 1), (1, -1)):
        rows = [(0, 0), (.3, 0), (.32, .015), (.32, .04), (.29, .055), (.29, .075), (.25, .09), (0, .09)]
        turned(m, pal, [(r, y + d * h) for r, h in rows], metal, 28, y, rim='pale')
    for i in range(max(frame, 1)):
        t = (i + .25) / max(frame, 1) * TAU
        x, z = .27 * math.cos(t), .27 * math.sin(t)
        q = np.linspace(.08, .92, 15)
        tube(m, pal, np.stack([0 * q + x, q, 0 * q + z], -1), .016 + .009 * np.array([0, 1, 0, 0, 0, 1, 1.6, .4, 1.6, 1, 0, 0, 0, 1, 0]), metal, 7, q, rim='pale')

    def bulb(y):  # Radius of the glass at a height.
        k = np.abs(np.asarray(y, float) - .5) / .41
        return .018 + .2 * np.sin(np.clip(k, 0, 1) ** .8 * math.pi * .62) ** 1.3
    if glass:
        y = np.linspace(.09, .91, 21)
        for i in range(8):
            t = i / 8 * TAU + .3
            for w, name in ((.05 if i % 4 == 0 else .018, 'cyan' if i % 2 else 'pale'),):
                p = np.stack([np.stack([bulb(y) * np.cos(t + q), y, bulb(y) * np.sin(t + q)], -1) for q in (-w, w)], 1)
                m.cells(p, paint(pal, name), np.stack([y, y], 1))
    sand = min(max(sand, 0), 1)
    grains = ['blue', 'sky', 'cyan', 'pale']
    if sand > .02:
        y = np.linspace(.5, .52 + .34 * sand, 9)
        turned(m, pal, [(r * .93, h) for r, h in zip(bulb(y), y)] + [(float(bulb(y[-1])) * .5, y[-1] - .03), (0, y[-1] - .06)], grains, 20, .6)
        tube(m, pal, np.array([[0, .12, 0], [0, .3, 0], [0, .5, 0]]), .006, ['pale', 'white'], 5, .5)
    if sand < .98:
        top = .11 + .3 * (1 - sand)
        y = np.linspace(.092, .092 + (top - .092) * .55, 6)
        turned(m, pal, [(r * .93, h) for r, h in zip(bulb(y), y)] + [(0, top)], grains, 20, .3)
    m.v = [v * [1, tall, 1] for v in m.v]
    return m


def gate(pal, width=1.05, rope=True, bands=3, lean=.05):
    """Great wooden gate, height 1, standing on the floor and facing the viewer. rope: thick cord with tassels. bands: rings on the posts. lean: how much the posts close at the top."""
    m, wood, dark = Mesh(), ['crack', 'bandDark', 'band', 'bandLight', 'bandPale'], ['background', 'crack', 'rockDark', 'rockLit']
    half = width * .39
    for z in (1, -1):
        y = np.linspace(.05, .9, 12)
        c = np.stack([z * (half - lean * y), y, 0 * y], -1)
        tube(m, pal, c, np.linspace(.055, .045, 12), wood, 12, y, rim='cyan')
        turned(m, pal, [(0, 0), (.085, 0), (.09, .02), (.09, .05), (.075, .075), (.062, .085), (.06, .1)], dark, 14, 0., (z * half, 0, 0), rim='cyan')
        for i in range(bands):
            h = .16 + i * .055
            turned(m, pal, [(.05, h - .014), (.064, h - .01), (.064, h + .01), (.05, h + .014)], ['blue', 'sky', 'cyan'], 12, h, (z * (half - lean * h), 0, 0))
    x = np.linspace(-1, 1, 21)

    def beam(wide, y, rise, tall, deep, names, lift=0.):
        c = np.stack([x * width * wide, y + rise * np.abs(x) ** 2.4, 0 * x], -1)
        ring = np.array([[-.5, -.5], [-.5, .5], [-.38, .62], [.38, .62], [.5, .5], [.5, -.5], [.38, -.6], [-.38, -.6], [-.5, -.5]])
        p = c[:, None] + np.stack([0 * ring[:, 0], ring[:, 1] * tall, ring[:, 0] * deep], -1)[None]
        p[..., 0] += (ring[:, 1] * tall * .5)[None] * x[:, None]  # The ends lean out.
        lit(m, p, pal, names, p[..., 1], c[:-1, None] * .5 + c[1:, None] * .5, lift, 'cyan')
        for i in (0, -1):
            m.poly(p[i, :-1], paint(pal, names[1]), y)
    beam(.6, .905, .055, .06, .15, wood)
    beam(.66, .97, .075, .045, .2, dark)
    beam(.475, .71, 0, .055, .085, wood)
    for z in (1, -1):
        block(m, pal, [z * (half - lean) - .075, .71, 0], [z * (half - lean) + .075, .71, 0], .035, .15, dark, .7)
    block(m, pal, [0, .735, .02], [0, .885, .02], .15, .05, dark, .8, .2, rim='cyan')
    glint(m, pal, (0, .81), .062, ['sky', 'pale'], .052, .22, 4, 0, (1., .7))
    if rope:
        t = np.linspace(-1, 1, 25)
        c = np.stack([t * (half - .04), .665 - .12 * (1 - t ** 2), .07 + 0 * t], -1)
        tube(m, pal, c, .024 * (1.2 - .6 * np.abs(t)) * (1 + .22 * (np.arange(25) % 2)), ['rockDark', 'rockLit', 'pale', 'white'], 8, .6)
        for k in (-.55, 0, .55):
            at = np.array([k * (half - .04), .665 - .12 * (1 - k * k), .085])
            for j, (dx, long) in enumerate(((-.012, .05), (.016, .1), (-.008, .15))):
                m.poly(at + np.array([[dx - .018, -long + .045, .004 * j], [dx + .018, -long + .045, .004 * j], [dx + .026, -long - .01, .004 * j], [dx - .01, -long - .01, .004 * j]]), paint(pal, 'white' if j % 2 else 'pale'), .5)
    return m


def planet(pal, bands=6, ring=True, craters=0, lean=18., seed=1):
    """World with flat clouds, a dark side and an edge of light. bands: 0 gives continents instead. ring: thin rings about it. Radius of the ball 0.62 with a ring, 1 without."""
    m = Mesh()
    size = .62 if ring else 1.
    e, a = np.linspace(-math.pi / 2, math.pi / 2, 49), np.linspace(0, TAU, 97)
    E, A = np.meshgrid(e, a, indexing='ij')
    n = np.stack([np.cos(E) * np.sin(A), np.sin(E), np.cos(E) * np.cos(A)], -1)
    tilt = math.radians(lean)
    n = n @ np.array([[math.cos(tilt), math.sin(tilt), 0], [-math.sin(tilt), math.cos(tilt), 0], [0, 0, 1]])
    q, v = A / TAU, E / math.pi + .5
    w = cloud(q, v, 6, 5, seed + 2, 4)
    if bands > 0:
        f = (v * bands + (w - .5) * .7) % 1
        kind = np.where(f < .5, 0, np.where(f < .8, 1, 2))
    else:
        kind = np.where(w > .56, 2, np.where(w > .5, 1, 0))
    sides = [['background', 'deep', 'glow', 'blue'], ['background', 'deep', 'blue', 'sky'], ['background', 'glow', 'sky', 'cyan']]
    k = np.clip(.42 + .62 * (n @ LIGHT) + (w - .5) * .16, 0, 1)
    c = np.choose(kind[..., None], [tones(pal, x, k) for x in sides])
    rng = np.random.default_rng(seed)
    for _ in range(craters):
        d = unit(rng.normal(size=3))
        far = np.arccos(np.clip(n @ d, -1, 1)) / rng.uniform(.08, .2)
        c = np.where((far < 1)[..., None], c * .6 + paint(pal, 'background') * .4, np.where((far < 1.25)[..., None], c * .6 + paint(pal, 'cyan') * .4, c))
    edge = smooth(.42, .12, n[..., 2]) * smooth(-.5, .35, n @ LIGHT) * (n[..., 2] > -.1)
    c = c + (paint(pal, 'pale') - c) * (edge * .6)[..., None]
    m.grid(n * size, c, v)
    if ring:
        t = np.linspace(0, TAU, 97)
        x, z = np.array([math.cos(tilt), math.sin(tilt), 0]), np.array([-math.sin(tilt) * .3, math.cos(tilt) * .3, .954])
        for r0, r1, name in ((.76, .8, 'blue'), (.81, .885, 'cyan'), (.89, .905, 'white'), (.915, .955, 'sky'), (.965, 1., 'deep')):
            p = np.stack([(np.cos(t)[:, None] * x + np.sin(t)[:, None] * z) * r for r in (r0, r1)], 1)
            far = p[:-1, 0] @ LIGHT  # The ball throws its shadow on the ring.
            shadow = (far < 0) & (np.linalg.norm(p[:-1, 0] - far[:, None] * LIGHT, axis=1) < size)
            m.cells(p, np.where(shadow[:, None], paint(pal, 'background'), paint(pal, name))[:, None], np.broadcast_to((t / TAU)[:, None], (97, 2)))
    return m


def eclipse(pal, corona=.55, rays=9, gem=True, thin=.03, seed=1):
    """Black sun with torn light around it. corona: reach of the light. rays: long streamers. gem: the one bright point on its edge. Use face camera."""
    m, rng = Mesh(), np.random.default_rng(seed)
    r0, t = .5, np.linspace(0, TAU, 181)
    q = t / TAU
    long = .35 + .5 * cloud(q, q * 0 + .4, 14, 2, seed + 3, 3)
    for i in range(rays):
        d = np.abs((t - rng.uniform(0, TAU) + math.pi) % TAU - math.pi)
        long = np.maximum(long, rng.uniform(.6, 1.) * np.exp(-d / rng.uniform(.05, .16)))
    x = np.linspace(0, 1, 12)
    for k, alpha, z in ((1., .55, -.03), (.55, .9, -.02)):
        X, T = np.meshgrid(x, t, indexing='ij')
        R = r0 * .97 + (r0 * 1.9 * corona * 1.0) * (long * k)[None] * X
        c = s.ramp(pal, X, ['white', 'pale', 'cyan', 'sky', 'blue', 'deep'], [0, .1, .28, .5, .75, 1.])
        m.grid(polar(R, T, z), np.concatenate([c, (alpha * (1 - X) ** 1.3)[..., None]], -1), X)
    m.cells(polar(np.array([0, r0])[None], t[:, None], 0), paint(pal, 'crack') * [.2, .2, .2, 1], np.zeros((181, 2)))
    disc_line(m, pal, r0, thin * .5, 'white', 1, .004, 180, u=0.)
    if gem:
        d = np.array([math.cos(.85), math.sin(.85)]) * r0
        glint(m, pal, d, .24, ['cyan', 'pale', 'white'], .01, .1, 4, .3)
    return m


def star(pal, points=4, thin=.07, turn=0., halo=.5, small=True):
    """Pointed glint with hollow sides, the flash of a blade or of a wish. points: 4, 6 or 8. thin: width of the middle. halo: soft light. small: short points between. Use face camera, grow it fast and turn it a little."""
    m = Mesh()
    if halo > 0:
        x, t = np.linspace(0, 1, 8), np.linspace(0, TAU, 41)
        c = np.stack([paint(pal, 'glow', halo * (1 - q) ** 2.2) for q in x])
        m.grid(polar((x * .62)[:, None], t[None], -.01), np.broadcast_to(c[:, None], (8, 41, 4)), np.broadcast_to(x[:, None], (8, 41)))
    turn = math.radians(turn)
    if small:
        glint(m, pal, (0, 0), .34, ['sky', 'pale'], 0, .2, points, turn + math.pi / points, (1., 1.))
    glint(m, pal, (0, 0), 1., ['sky', 'pale', 'white'], .008, thin, points, turn, (1., .7))
    return m


def roots(pal, count=8, thorns=6, rise=.45, twist=1., thick=.05, seed=1):
    """Thorny roots that creep out of the origin and rise from the floor, radius near 1. rise: height of their points. thorns: on each. Wipe makes them grow."""
    m, rng = Mesh(), np.random.default_rng(seed)
    names = ['crack', 'bandDark', 'band', 'bandLight', 'bandPale']
    for i in range(count):
        a, u = (i + rng.uniform(-.3, .3)) / count * TAU, np.linspace(0, 1, 18)
        long, up = rng.uniform(.65, 1.), rise * rng.uniform(.5, 1.3)
        bend = a + twist * (.5 * np.sin(u * rng.uniform(3, 5.5) + rng.uniform(0, 6)) * u + rng.uniform(-.5, .5) * u ** 2)
        r = long * u * (1 - .18 * u ** 3)
        y = thick * 1.3 + np.abs(np.sin(u * math.pi * rng.uniform(1.3, 2.3))) * .13 * (1 - u) + up * smooth(.55, 1., u) ** 1.4
        c = np.stack([r * np.cos(bend), y, r * np.sin(bend)], -1)
        w = thick * rng.uniform(.75, 1.25) * (1 - u) ** .7 + .003
        tube(m, pal, c, w * (1 + .1 * (np.arange(18) % 2)), names, 7, u, rim='sky')
        side, over = frames(c)
        for j in range(thorns):
            k = int(3 + j * 13 / max(thorns, 1))
            t = rng.uniform(0, TAU)
            d = unit(side[k] * math.cos(t) + over[k] * math.sin(t) + [0, .5, 0])
            q = unit(c[k + 1] - c[k])
            tube(m, pal, np.stack([c[k] + d * w[k] * .6, c[k] + d * w[k] * 1.9 + q * w[k] * .5, c[k] + d * w[k] * 3.1 + q * w[k] * 1.7]), [w[k] * .5, w[k] * .27, .0008], ['band', 'bandLight', 'cyan'], 5, u[k], caps=False)
    return m


def ruin(pal, pieces=9, column=True, spread=.8, moss=False, seed=1):
    """Broken column among fallen blocks, standing on the floor, about 1 high. pieces: blocks around it. moss: a line of light in the cracks."""
    m, rng = Mesh(), np.random.default_rng(seed)
    stone = ['crack', 'rockDark', 'gap2', 'rockLit', 'bandPale']
    pal = {**pal, 'gap2': '#%02x%02x%02x' % tuple(int(x * 255) for x in (s.rgb(pal['rockDark']) + s.rgb(pal['rockLit'])) / 2)}

    def drum(at, turn, long, r, broken):
        t = np.linspace(0, TAU, 41)
        fl = 1 - .07 * (np.abs(np.cos(t * 8)) ** .6)
        top = long - (broken * (.5 + .5 * np.sin(t * 2 + 1)) + broken * .5 * np.abs(np.sin(t * 5 + 2)) if broken else 0 * t)
        rows = [(1.0 * fl, 0 * t), (fl, top * .5), (fl, top - .012), (fl * .92, top)]
        p = np.stack([np.stack([r * k * np.sin(t), y, r * k * np.cos(t)], -1) for k, y in rows])
        p = p @ turn.T + at
        axis = turn[:, 1]
        c = at + axis * long / 2
        mid = (p[1:, 1:] + p[:-1, :-1]) / 2
        n = unit(np.cross(p[1:, 1:] - p[:-1, :-1], p[:-1, 1:] - p[1:, :-1]))
        way = mid - c - ((mid - c) @ axis)[..., None] * axis
        n = n * np.where((n * way).sum(-1) < 0, -1, 1)[..., None]
        groove = np.where(np.abs(np.cos((t[:-1] + t[1:]) * 4)) > .8, -.16, 0)
        m.cells(p, tones(pal, stone, .5 + .5 * n @ LIGHT + groove, 'sky', smooth(.55, 1, n[..., 0]) * .5), np.clip(p[..., 1], 0, 1))
        for i in range(40):
            m.poly(np.stack([at + axis * top.mean() * .97, p[3, i], p[3, i + 1]]), tones(pal, stone, np.array(.62 + .3 * axis @ LIGHT * rng.uniform(.6, 1.1))), .5)

    def spin(x, z):
        a, b = math.radians(x), math.radians(z)
        return np.array([[math.cos(b), -math.sin(b), 0], [math.sin(b), math.cos(b), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    if column:
        block(m, pal, [-.24, .04, 0], [.24, .04, 0], .08, .48, stone, 0., .2, rim='sky')
        turned(m, pal, [(.21, .08), (.215, .1), (.19, .13), (.17, .14)], stone, 24, .1)
        drum(np.array([0, .14, 0]), spin(0, 0), .32, .16, 0)
        drum(np.array([.012, .47, .006]), spin(0, -2), .46, .155, .2)
        drum(np.array([.44, .15, .22]), spin(8, 82), .34, .15, .1)
    for i in range(pieces):
        t = (i + rng.uniform(-.3, .3)) / max(pieces, 1) * TAU
        r, q = spread * rng.uniform(.55, 1.1), rng.uniform(.05, .13)
        at = np.array([r * math.cos(t), q * .4, r * math.sin(t)])
        d = np.array([math.cos(t * 3), rng.uniform(-.25, .25), math.sin(t * 3)]) * q
        block(m, pal, at - d, at + d, q * rng.uniform(.8, 1.4), q * rng.uniform(.8, 1.4), stone, .1, .28, rng.uniform(-.06, .06), 'sky')
    if moss:
        tube(m, pal, np.stack([[.165 * math.sin(a + .4), h, .165 * math.cos(a + .4)] for a, h in zip(np.linspace(-.5, .8, 9), .2 + .5 * np.linspace(0, 1, 9) + .03 * (np.arange(9) % 2))]), .006, ['cyan', 'pale'], 4, .5)
    return m


# --- free forms -------------------------------------------------------------

def lathe(pal, rows=((.0, 0.), (.3, 0.), (.34, .04), (.2, .1), (.12, .3), (.3, .6), (.32, .7), (.26, .74), (.0, .7)), sides=28, flutes=0, dark='bandDark', mid='band', light='bandLight', shine='bandPale', rim='cyan'):
    """Any round form: rows of radius and height, from the foot up, turned about y. Vase, tower, bell, crown, orb holder. flutes: grooves around it."""
    q = np.asarray(rows, float)
    if q.shape[0] < 2 or q.shape[1] != 2 or (q[:, 0] < 0).any():
        raise ValueError('rows need two or more [radius, height], radius not below 0')
    m = Mesh()
    sides = max(sides, 3, flutes * 4)
    turned(m, pal, rows, [dark, mid, light, shine], min(sides, 160), rim=rim, wave=.04 if flutes else 0., waves=flutes)
    return m


def clip_ears(p):
    """Triangles of a simple outline, also a hollow one."""
    def cross(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    left, out = list(range(len(p))), []
    while len(left) > 3:
        for i in range(len(left)):
            a, b, c = left[i - 1], left[i], left[(i + 1) % len(left)]
            if cross(p[a], p[b], p[c]) <= 1e-12:
                continue
            if any(cross(p[a], p[b], p[q]) >= -1e-12 and cross(p[b], p[c], p[q]) >= -1e-12 and cross(p[c], p[a], p[q]) >= -1e-12 for q in left if q not in (a, b, c)):
                continue
            out.append((a, b, c))
            left.pop(i)
            break
        else:
            raise ValueError('the outline crosses itself')
    return out + [tuple(left)]


def plate(pal, rows=((-.5, -.6), (.5, -.6), (.5, .2), (0., .7), (-.5, .2)), thick=.16, bevel=.05, line=.09, dark='bandDark', mid='band', light='bandLight', shine='bandPale', carve='crack'):
    """Any flat form with real thickness: rows of x and y around its outline, hollows allowed. Shield, emblem, axe head, letter, arrow. bevel: cut edge. line: carved line at this distance from the edge, 0 for none."""
    p = np.asarray(rows, float)
    if len(p) < 3 or p.shape[1] != 2:
        raise ValueError('rows need three or more [x, y]')
    area = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]) / 2
    if abs(area) < 1e-6:
        raise ValueError('the outline is empty')
    p = p if area > 0 else p[::-1]
    names = [dark, mid, light, shine]
    d0, d1 = unit(p - np.roll(p, 1, 0)), unit(np.roll(p, -1, 0) - p)
    n0, n1 = np.stack([-d0[:, 1], d0[:, 0]], -1), np.stack([-d1[:, 1], d1[:, 0]], -1)
    mean = (n0 + n1) / np.maximum(1 + (n0 * n1).sum(1), .35)[:, None]

    def inset(k):
        return p + mean * k
    m, h = Mesh(), thick / 2
    low, high = p.min(0), p.max(0)

    def u(q):
        return (q[..., 1] - low[1]) / max(high[1] - low[1], 1e-6)

    def side(a, za, b, zb, boost=0.):
        q = np.stack([np.column_stack([a, np.full(len(a), za)]), np.column_stack([b, np.full(len(b), zb)])])
        q = np.concatenate([q, q[:, :1]], 1)
        n = unit(np.cross(q[0, 1:] - q[0, :-1], q[1, :-1] - q[0, :-1]))
        if abs(za - zb) > 1e-9:
            out = -np.concatenate([n1, np.zeros((len(p), 1))], 1)
            n = n * np.where((n * (out + [0, 0, .01])).sum(1) < 0, -1, 1)[:, None]
        m.cells(q, tones(pal, names, .5 + .5 * n @ LIGHT + boost)[None], u(q))
    tris = clip_ears(p)
    top = inset(bevel)
    side(p, -h, p, h - bevel)
    side(p, h - bevel, top, h, .1)
    m.add(np.column_stack([top, np.full(len(p), h)]), tris, tones(pal, names, np.array(.66)), u(top))
    m.add(np.column_stack([p, np.full(len(p), -h)]), [t[::-1] for t in tris], paint(pal, dark), u(p))
    if line > 0:
        a, b, c = inset(bevel + line), inset(bevel + line * 1.22), inset(bevel + line * 1.42)
        for x, y, z, name in ((a, b, .002, carve), (b, c, .003, shine)):
            q = np.stack([np.column_stack([x, np.full(len(p), h + z)]), np.column_stack([y, np.full(len(p), h + z)])])
            q = np.concatenate([q, q[:, :1]], 1)
            m.cells(q, paint(pal, name), u(q))
    return m


def sweep(pal, rows=((-.5, 0., 0., .02), (-.2, .25, 0., .09), (.2, -.1, 0., .07), (.5, .2, 0., .01)), sides=10, steps=40, flat=1., ribs=0, dark='bandDark', mid='band', light='bandLight', shine='bandPale', rim='cyan'):
    """Any bent form: rows of x, y, z and radius, joined by a smooth line. Horn, tentacle, chain of a kusarigama, dragon neck, vine. flat: thickness as a part of the width. ribs: rings along it. Wipe makes it grow."""
    q = np.asarray(rows, float)
    if len(q) < 2 or q.shape[1] != 4 or (q[:, 3] < 0).any() or (np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1) < 1e-5).any():
        raise ValueError('rows need two or more different points [x, y, z, radius], radius not below 0')
    n = max(4, min(steps, 200))
    t = np.linspace(0, len(q) - 1, n)
    i = np.minimum(t.astype(int), len(q) - 2)
    x = (t - i)[:, None]
    a, b, c, d = q[np.maximum(i - 1, 0)], q[i], q[i + 1], q[np.minimum(i + 2, len(q) - 1)]
    p = .5 * (2 * b + (c - a) * x + (2 * a - 5 * b + 4 * c - d) * x ** 2 + (3 * b - 3 * c + d - a) * x ** 3)
    r = np.maximum(p[:, 3], 0)
    if ribs:
        r = r * (1 + .16 * np.cos(np.linspace(0, TAU * ribs, n)))
    m = Mesh()
    tube(m, pal, p[:, :3], r, [dark, mid, light, shine], max(3, min(sides, 40)), rim=rim, flat=flat)
    return m


def trail(pal, points=((0., 0., 0., -.1, .55, 0.), (.12, .02, .0, .3, .62, 0.), (.2, 0., 0., .62, .45, 0.), (.22, -.06, 0., .8, .1, 0.), (.2, -.12, 0., .75, -.3, 0.)), torn=.4, dark=.0, soft=.5, seed=1):
    """What a hand or a blade leaves in the air. With body: of (handR), time [start, end] of the blow, and from and to, the two ends of the blade in the hand, or width; it then stands and moves by itself. Without body: points, rows of its two ends. torn: gaps at its tail. dark: shadow behind, 0 to 1. soft: light inside."""
    m, rng = Mesh(), np.random.default_rng(seed)
    q = np.asarray(points, float)
    if len(q) < 2 or q.shape[1] != 6:
        raise ValueError('points need two or more rows of six numbers')
    n = max(40, len(q) * 2)
    at, u = np.linspace(0, 1, len(q)), np.linspace(0, 1, n)
    q = np.stack([np.interp(u, at, q[:, i]) for i in range(6)], -1)
    for _ in range(3):
        q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
    base, tip = q[:, :3], q[:, 3:]
    reach = np.minimum(1, 1.25 * u ** .55) * np.clip((1 - u) / .06, 0, 1) ** .5  # Thin at the tail, full at the blade.
    cols = 11
    x = np.linspace(0, 1, cols)  # 0 at the outer edge.
    side = unit(np.cross(np.gradient(tip, axis=0), base - tip) + 1e-9)

    def sheet(k, names, stops, alpha, z, tear):
        p = tip[:, None] + (base - tip)[:, None] * (x[None] * reach[:, None] * k)[..., None] + (side * z)[:, None]
        X = np.broadcast_to(x, (n, cols))
        c = s.ramp(pal, X, names, stops)
        lane = rng.random(cols)
        lane = (lane + np.roll(lane, 1)) / 2
        gone = smooth(tear * lane, tear * lane + .14, u[:, None]) if tear > 0 else 1.
        al = alpha(X) * gone * (.35 + .65 * smooth(0, .5, u))[:, None]
        m.grid(p, np.concatenate([c, np.clip(al, 0, 1)[..., None]], -1), np.broadcast_to(u[:, None], (n, cols)))
    if dark > 0:
        sheet(1.12, ['crack', 'background', 'deep'], [0, .5, 1], lambda X: dark * smooth(1, .45, X), -.012, torn * .6)
    sheet(1., ['cyan', 'sky', 'blue', 'deep'], [0, .2, .5, 1], lambda X: soft * (1 - X) ** 1.4 + .08 * (1 - X), 0., torn)
    # Flat torn lines that follow the edge: the drawing of the blow.
    for j, (v0, v1, name, begin) in enumerate(((.0, .075, 'white', .0), (.075, .15, 'pale', .1), (.15, .24, 'cyan', .22), (.31, .36, 'pale', .38), (.45, .53, 'sky', .3), (.62, .65, 'cyan', .5), (.76, .81, 'blue', .45))):
        lo = min(begin * (.6 + torn) + rng.uniform(0, .08), .85)
        w = np.clip((u - lo) / .35, 0, 1) ** .7 * np.clip((1 - u) / .05, 0, 1)
        mid = (v0 + v1) / 2
        a, b = (mid - (mid - v0) * w) if j else 0 * w, (mid + (v1 - mid) * w) if j else v1 * w
        p = np.stack([tip + (base - tip) * (k * reach)[:, None] + side * (.004 + j * .0012) for k in (a, b)], 1)
        m.cells(p[u >= lo], paint(pal, name), np.stack([u, u], 1)[u >= lo])
    return m


s.SHAPES.update({f.__name__: f for f in (sky, ground, gear, dial, lotus, wing, galaxy, hole, curtain, dome, blade, hourglass, gate, planet, eclipse, star, roots, ruin, lathe, plate, sweep, trail)})
s.SOLID.update(('sky', 'ground', 'gear', 'lotus', 'blade', 'hourglass', 'gate', 'planet', 'roots', 'ruin', 'lathe', 'plate', 'sweep'))
