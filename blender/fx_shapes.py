"""Effect pieces as plain numpy meshes. The look is baked into vertex colours, so no texture or shader
is needed and the same mesh reads alike in Blender, Godot and Roblox.

Space: x right (travel), y up, z to the viewer. Every piece is built around the origin with radius,
length or height 1. U runs along a strip from tail (0) to head (1), so a player can draw it on.
Colours are sRGB with alpha. Counts and angles have defaults; a recipe changes them by name.
"""
import math
import numpy as np

TAU = math.tau


def rgb(value):
    return np.array([int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)], float)


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def smooth(a, b, x):
    x = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Mesh:
    """Triangles with one colour and one U per corner vertex."""

    def __init__(self):
        self.v, self.f, self.c, self.u, self.n = [], [], [], [], 0

    def add(self, points, faces, color, u=0.):
        p = np.asarray(points, float).reshape(-1, 3)
        c = np.broadcast_to(np.asarray(color, float), (len(p), 4))
        self.v.append(p)
        self.c.append(c)
        self.u.append(np.broadcast_to(np.asarray(u, float), (len(p),)))
        self.f.append(np.asarray(faces, int).reshape(-1, 3) + self.n)
        self.n += len(p)

    def grid(self, p, color, u=None, close=False):
        """Smooth patch. p[a,b,3], color[a,b,4]. close joins the last row b to the first."""
        a, b = p.shape[:2]
        i = np.arange(a * b).reshape(a, b)
        j = np.concatenate([i, i[:, :1]], 1) if close else i
        q = np.stack([j[:-1, :-1], j[1:, :-1], j[1:, 1:], j[:-1, 1:]], -1).reshape(-1, 4)
        u = np.zeros((a, b)) if u is None else np.broadcast_to(u, (a, b))
        self.add(p, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), np.broadcast_to(color, (a, b, 4)).reshape(-1, 4), u.ravel())

    def cells(self, p, color, u=None):
        """Flat tones: one colour per cell, color[a-1,b-1,4]."""
        a, b = p.shape[:2]
        q = np.stack([p[:-1, :-1], p[1:, :-1], p[1:, 1:], p[:-1, 1:]], 2).reshape(-1, 3)
        n = (a - 1) * (b - 1)
        k = np.arange(n)[:, None] * 4
        c = np.repeat(np.broadcast_to(color, (a - 1, b - 1, 4)).reshape(-1, 4), 4, 0)
        if u is None:
            w = np.zeros(n * 4)
        else:
            u = np.broadcast_to(u, (a, b))
            w = np.stack([u[:-1, :-1], u[1:, :-1], u[1:, 1:], u[:-1, 1:]], 2).ravel()
        self.add(q, np.concatenate([k + [0, 1, 2], k + [0, 2, 3]]), c, w)

    def poly(self, points, color, u=0.):
        """Convex outline as a fan."""
        n = len(points)
        self.add(points, [[0, i, i + 1] for i in range(1, n - 1)], color, u)

    def arrays(self):
        v, f, c, u = np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.c), np.concatenate(self.u)
        t = v[f]
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
        seen = c[f][:, :, 3].max(1) > .002  # A fully clear triangle only costs fill rate.
        return v, f[(area > 1e-10) & seen], np.clip(c, 0, 1), np.clip(u, 0, 1)


def paint(pal, name, alpha=1.):
    return np.append(rgb(pal[name] if name in pal else name), alpha)


def polar(r, a, z=0.):
    r, a = np.broadcast_arrays(np.asarray(r, float), np.asarray(a, float))
    return np.stack([r * np.cos(a), r * np.sin(a), np.broadcast_to(z, r.shape)], -1)


def ramp(pal, v, names, stops):
    c = np.array([rgb(pal[n]) for n in names])
    return np.stack([np.interp(v, stops, c[:, i]) for i in range(3)], -1)


# --- the ball ---------------------------------------------------------------

def core(pal, arms=8, thin=9, rim=14, curl=145., white=.35, detail=1., seed=7, deep='blue', contrast=1.):
    """Spiral dome that always faces the camera. Positive curl: arms turn clockwise going out, as seen."""
    rng = np.random.default_rng(seed)
    nr, na = max(12, int(60 * detail)), max(48, int(158 * detail))
    r = np.concatenate([[0, .12, .2], np.linspace(.26, .94, nr - 7), [.955, .97, .985, 1.]])
    # The grid turns with the arms, so their edges stay sharp with few triangles.
    a = np.arange(na) / na * TAU - np.radians(curl) * (r[:, None] - .3)
    R = np.broadcast_to(r[:, None], a.shape)
    th = -np.degrees(a)
    v = np.zeros_like(a)

    def streak(t0, r0, r1, w0, gain, k=curl):
        nonlocal v
        t = np.clip((R - r0) / (r1 - r0), 0, 1)
        d = np.abs((th - t0 - k * (R - .3) + 180) % 360 - 180) * math.pi / 180 * R
        w = w0 * (1 - t) ** .8 + .006
        e = np.clip((w - d) / (.25 * w + .012) + .5, 0, 1) * ((R >= r0 - .05) & (R <= r1))
        v = np.maximum(v, e * (gain - .25 * t))
    wide = .17 * 8 / max(arms, 1)
    for i in range(arms):
        streak(i * 360 / arms + rng.uniform(-10, 10), .22, rng.uniform(.8, 1.), min(wide, .26) * rng.uniform(.8, 1.25), 1.)
    for i in range(thin):
        streak(i * 360 / max(thin, 1) + rng.uniform(-14, 14), .45, rng.uniform(.75, .98), .05, .78)
    for i in range(rim):
        streak(i * 360 / max(rim, 1) + rng.uniform(-9, 9), .79, 1., rng.uniform(.06, .11), .9, curl + 45)
    w = white
    v = np.maximum(v, np.interp(R, [0, w * .86, w * 1.15, .55, .77, .9, 1], [1, 1, .8 / contrast, .48 / contrast, .18 / contrast, .3 / contrast, .42]))
    v = np.maximum(v, np.clip(1 - np.abs(R - .975) / .03, 0, 1) * .88)
    # Flat tones with a narrow step between them.
    q = v * 6
    v = (np.floor(q) + smooth(.12, .88, q % 1)) / 6
    c = np.concatenate([ramp(pal, v, [deep, 'sky', 'cyan', 'pale', 'pale', 'white'], [.16, .34, .5, .66, .82, .97]), np.ones(v.shape + (1,))], -1)
    m = Mesh()
    m.grid(polar(R, a, np.sqrt(np.maximum(1 - R * R, 0)) * .9), c, close=True)
    return m


def shell(pal, rim=.04, power=2.7, facets=9, body=.42, seed=4):
    """Bubble baked as a camera-facing disc: clear middle, bright rim, flat reflections."""
    rng = np.random.default_rng(seed)
    m = Mesh()
    r = np.concatenate([np.linspace(.3, .9, 12), [.93, 1 - rim * 1.5, 1 - rim, 1 - rim * .35, 1.]])
    a = np.arange(96) / 96 * TAU
    R = np.broadcast_to(r[:, None], (len(r), 96))
    A = np.broadcast_to(a, R.shape)
    edge = smooth(1 - rim * 1.6, 1 - rim, R)
    light = .82 + .18 * np.cos(A - math.radians(130))
    al = body * np.clip((R - .3) / .7, 0, 1) ** power + edge * light * .75
    col = rgb(pal['band']) * (1 - edge[..., None]) + ramp(pal, light, ['cyan', 'pale', 'white'], [.6, .85, 1]) * edge[..., None]
    m.grid(polar(R, A), np.concatenate([col, np.clip(al, 0, 1)[..., None]], -1), close=True)

    def lens(mid, span, r0, r1, name, alpha, skew=0.):
        t = np.linspace(-1, 1, 9)
        out = polar(np.full(9, r1), np.radians(mid + t * span / 2), .012)
        inner = polar(r0 + (r1 - r0) * np.abs(t) ** 2.4, np.radians(mid + skew + t * span / 2), .012)
        m.grid(np.stack([inner, out], 1), paint(pal, name, alpha))
    for i in range(facets):
        mid = i * 360 / max(facets, 1) + rng.uniform(-12, 12)
        deep = 1.35 if 235 < mid % 360 < 310 else 1.
        lens(mid, rng.uniform(26, 44), .94 - rng.uniform(.1, .2) * deep, .945, ['band', 'sky', 'pale'][i % 3], [.34, .22, .2][i % 3], rng.uniform(-9, 9))
    lens(130, 30, .8, .92, 'white', .85, 4)
    lens(76, 12, .84, .92, 'pale', .5)
    t = np.linspace(0, TAU, 17)[:-1]
    spot = np.stack([.2 * np.cos(t), .085 * np.sin(t), t * 0 + .014], -1)
    s, c = math.sin(math.radians(-50)), math.cos(math.radians(-50))
    spot = spot @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + polar(.77, math.radians(40))
    m.poly(spot, paint(pal, '#c9d6f2', .45))
    return m


def halo(pal, inner=.0, power=2.2, strength=.6, color='glow'):
    """Soft light around a piece. Radius 1 is where it ends. inner: radius of the empty middle; the light is strongest there."""
    r = np.linspace(inner, 1, 12)
    a = np.arange(48) / 48 * TAU
    al = strength * (1 - (r - inner) / (1 - inner)) ** power
    c = np.concatenate([np.broadcast_to(rgb(pal[color]), (12, 48, 3)), np.broadcast_to(al[:, None, None], (12, 48, 1))], -1)
    m = Mesh()
    m.grid(polar(r[:, None], a[None]), c, close=True)
    return m


# --- strips -----------------------------------------------------------------

def strip(m, center, side, width, tones, u=None, slant=0.):
    """Flat-toned band. tones: [(v0, v1, function(u) -> rgba)] across the width."""
    n = len(center)
    g = np.linspace(0, 1, n)  # Place along the strip. u is only the label used to draw it on.
    u = g if u is None else u
    for v0, v1, tone in tones:
        lines = []
        for v in (v0, v1):
            at = np.clip(g + slant * (v - .5), 0, 1)
            c = np.stack([np.interp(at, g, center[:, i]) for i in range(3)], -1)
            s = np.stack([np.interp(at, g, side[:, i]) for i in range(3)], -1)
            lines.append(c + s * (np.interp(at, g, width) * (v - .5))[:, None])
        p = np.stack(lines, 1)
        m.cells(p, np.stack([tone(x) for x in (g[:-1] + g[1:]) / 2])[:, None], np.stack([u, u], 1))


def taper(u, start=.3, end=.35, power=.8):
    return np.minimum(np.clip(u / max(start, 1e-3), 0, 1), np.clip((1 - u) / max(end, 1e-3), 0, 1)) ** power


def patches(pal, names, alphas, count, seed):
    pick = np.random.default_rng(seed).integers(0, len(names), count)
    return lambda u: paint(pal, names[pick[min(int(u * count), count - 1)]], alphas[pick[min(int(u * count), count - 1)]])


def ribbon(pal, turns=2., pitch=.87, width=.26, cone=0., steps=110, seed=2, bright=False):
    """Band wound round the y axis with radius 1, translucent with pale borders."""
    u = np.linspace(0, 1, steps)
    a = u * turns * TAU
    r = 1 - cone * u
    c = np.stack([r * np.cos(a), (u - .5) * turns * pitch, r * np.sin(a)], -1)
    side = np.tile([0., 1., 0.], (steps, 1))
    wave = .62 + .38 * np.sin(a + .6)  # Wide in front, thin behind.
    w = width * wave * taper(u, .16, .16) + .004
    m = Mesh()
    if bright:
        inner = [lambda x: paint(pal, 'pale', .95), lambda x: paint(pal, 'cyan', .9), lambda x: paint(pal, 'sky', .7)]
        line = lambda x: paint(pal, 'white')
    else:
        inner = [patches(pal, ['band', 'bandLight', 'bandDark', 'bandPale'], [.7, .7, .62, .66], max(3, round(7 * turns)), seed + i) for i in range(3)]
        line = lambda x: paint(pal, 'pale', .92)
    k = len(inner)
    tones = [(0, .06, line)] + [(.06 + .88 * i / k, .06 + .88 * (i + 1) / k, t) for i, t in enumerate(inner)] + [(.94, 1, line)]
    strip(m, c, side, w, tones, slant=.05)
    return m


def orbit(pal, sweep=330., width=.2, thin=.35, steps=90, lift=0.):
    """One bright loop of radius 1 round the y axis. Wide at the left and right turns."""
    u = np.linspace(0, 1, steps)
    a = np.radians(-90 - sweep / 2 + u * sweep) * -1
    c = np.stack([np.cos(a), lift * (u - .5), np.sin(a)], -1)
    side = np.tile([0., 1., 0.], (steps, 1))
    w = width * (thin + (1 - thin) * np.abs(np.cos(a)) ** 1.6) * taper(u, .22, .22, .7) + .003
    fade = lambda x: 1 - .55 * max(0., math.sin(math.radians(90 + sweep / 2 - x * sweep)) * -1)
    m = Mesh()
    strip(m, c, side, w, [
        (0, .12, lambda x: paint(pal, 'sky', .9 * fade(x))),
        (.12, .34, lambda x: paint(pal, 'cyan', fade(x))),
        (.34, .8, lambda x: paint(pal, 'white', fade(x))),
        (.8, 1, lambda x: paint(pal, 'cyan', .95 * fade(x)))])
    return m


def arc(pal, sweep=130., width=.05, color='cyan', core='white', steps=36, flat=False):
    """Thin tapered arc of radius 1, centred on the top. Width points outward."""
    u = np.linspace(0, 1, steps)
    a = np.radians(90 - sweep / 2 + u * sweep)
    c = polar(np.ones(steps), a)
    w = width * taper(u, .5, .5, .7) + .002
    m = Mesh()
    side = np.tile([0., 0., 1.], (steps, 1)) if flat else c
    strip(m, c, side, w, [(0, .25, lambda x: paint(pal, color, .9)), (.25, .75, lambda x: paint(pal, core)), (.75, 1, lambda x: paint(pal, color, .9))])
    return m


def slash(pal, sweep=70., thick=.12, peak=.3, barbs=2, seed=1, glow=.4, centered=False):
    """Crescent of radius 1 with hooked barbs. centered: length 1 along x around the origin, heavy end at -x."""
    rng = np.random.default_rng(seed)
    m = Mesh()
    n = 48
    u = np.linspace(0, 1, n)
    length = math.radians(sweep)

    def path(x):
        return np.radians(90 + sweep / 2 - np.asarray(x) * sweep)

    def body(x):
        x = np.asarray(x, float)
        return thick * length * np.where(x < peak, np.sin(np.clip(x / peak, 0, 1) * math.pi / 2) ** 1.3, np.clip((1 - x) / (1 - peak), 0, 1) ** 1.35)
    a, w = path(u), body(u)
    if glow:
        spread = np.array([-1., -.35, .35, 1.])
        reach = w[:, None] * .7 + .09 * length * taper(u, .3, .3)[:, None]
        m.grid(polar(1 + spread * reach, a[:, None], -.01), np.stack([paint(pal, 'glow', x) for x in (0, glow, glow, 0)])[None], u[:, None])
    side = polar(np.ones(n), a)
    strip(m, polar(np.ones(n), a), side, w + .002, [
        (0, .14, lambda x: paint(pal, 'sky')), (.14, .42, lambda x: paint(pal, 'cyan')),
        (.42, .84, lambda x: paint(pal, 'white')), (.84, 1, lambda x: paint(pal, 'cyan'))])
    for i in range(barbs):  # A hook leaves the body at a shallow angle and bends away.
        at = peak * .7 + (i + rng.uniform(.1, .5)) / max(barbs, 1) * .42
        out = -1 if i % 2 == 0 else 1
        size = length * rng.uniform(.24, .36)
        t = np.linspace(0, 1, 16)
        rad = 1 + out * (body(at) * .12 + size * .3 * t ** 1.9)
        c = polar(rad, path(at) - t * size, .004)
        across = unit(np.cross(np.gradient(c, axis=0), [0, 0, 1.])) * -1
        wide = float(body(at)) * .75 * np.sin(np.clip(t * 5, 0, 1) * math.pi / 2) * (1 - t) ** .75 + .001
        tones = [(0, .24, 'cyan'), (.24, .8, 'white'), (.8, 1, 'cyan')]
        strip(m, c, across, wide, [(p, q, lambda x, name=name: paint(pal, name)) for p, q, name in tones], u=np.clip(at + t * .35, 0, 1))
    if centered:
        k = 1 / (2 * math.sin(length / 2))
        m.v = [(v - [0, (1 + math.cos(length / 2)) / 2, 0]) * k for v in m.v]
    return m


def hoop(pal, height=.18, top=.93, plates=8, plate=28., slant=.35, line=.03, dark=.6, seed=3):
    """Short upright wall of radius 1 with lit slanted plates, outlined on both rims."""
    rng = np.random.default_rng(seed)
    n = 96
    a = np.linspace(0, TAU, n + 1)

    def wall(v0, v1, angles0, angles1, push=1.):
        def row(v, ang):
            r = (1 + (top - 1) * v) * push
            return np.stack([r * np.cos(ang), np.full(len(ang), (v - .5) * height), r * np.sin(ang)], -1)
        return np.stack([row(v0, angles0), row(v1, angles1)], 1)
    m = Mesh()
    m.cells(wall(0, 1, a, a), paint(pal, 'gap', dark))
    for i in range(plates):
        mid = (i + rng.uniform(-.12, .12)) / max(plates, 1) * TAU
        w = math.radians(plate * rng.uniform(.88, 1.14)) / 2
        t = np.linspace(-w, w, 9)
        lean = slant * height
        for name, v0, v1 in (('pale', .1, .34), ('cyan', .34, .9)):
            for push in (.997, 1.003):  # Lit on both sides of the wall.
                m.cells(wall(v0, v1, mid + t - lean * (v0 - .5), mid + t - lean * (v1 - .5), push), paint(pal, name))
    e = line / max(height, .01)
    for v0, v1, name in ((-e, .03, 'white'), (.97, 1 + e * .55, 'sky')):
        for push in (.996, 1.004):
            m.cells(wall(v0, v1, a, a, push), paint(pal, name))
    return m


def ring(pal, width=.05, glow=.25, broken=0, seed=1):
    """Flat ring of radius 1 on the floor, with a soft skirt."""
    n = 96
    a = np.linspace(0, TAU, n + 1)
    m = Mesh()

    def flat(r, ang, y=0.):
        q = polar(r, ang)
        return np.stack([q[..., 0], np.full(q.shape[:-1], y), q[..., 1]], -1)
    keep = np.ones(n, bool)
    if broken:
        keep = np.sin((a[:-1]) * broken + np.random.default_rng(seed).uniform(0, 6)) > -.35
    r = np.array([1 - width / 2, 1 - width / 6, 1 + width / 6, 1 + width / 2])
    c = np.stack([np.stack([paint(pal, x, 1. if k else 0.) for x in ('sky', 'white', 'cyan')]) for k in keep])
    m.cells(flat(r[None], a[:, None], .002), c)
    if glow:
        r = np.array([1 - width * 5, 1 - width / 2, 1 + width / 2, 1 + width * 5])
        m.grid(flat(r[None], a[:, None]), np.stack([paint(pal, 'glow', x) for x in (0, glow, glow, 0)])[None])
    return m


# --- light ------------------------------------------------------------------

def spike(m, pal, deg, length, width, z=0., only=None, tones=('sky', 'cyan', 'white'), start=0., broken=False, concave=.12, inset=.27):
    a = math.radians(deg)
    d, s = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
    t = np.linspace(0, 1, 6)
    w = (1 - t) - concave * np.sin(t * math.pi)
    for i, name in enumerate(tones):
        if only is not None and i != only:
            continue
        k = 1 - i * inset
        reach = start + (length - start) * t * (1 - .06 * i)
        p = d * reach[:, None]
        half = s * (np.maximum(w, 0) * width / 2 * k)[:, None]
        q = np.stack([p - half, p + half], 1) + [0, 0, z + i * .006]
        if broken:  # A gap, then a separate needle.
            m.cells(q[:4], paint(pal, name))
            x = np.array([.68, .8, 1.])
            p = d * (length * x)[:, None]
            half = s * (np.array([0, .16, 0]) * width * k)[:, None]
            m.cells(np.stack([p - half, p + half], 1) + [0, 0, z + i * .006], paint(pal, name))
        else:
            m.cells(q, paint(pal, name))


def flare(pal, long=((90, 1.), (270, .96), (180, .86), (0, .88)), diagonal=((44, 1.05), (222, 1.), (136, .9), (318, .88)), short=8, width=.24, glow=.6, broken=2):
    """Star of light. The first broken diagonals end in a loose needle."""
    m = Mesh()
    if glow:
        r = np.linspace(0, .62, 9)
        a = np.arange(40) / 40 * TAU
        c = np.stack([paint(pal, 'glow', glow * (1 - x / .62) ** 1.7) for x in r])
        m.grid(polar(r[:, None], a[None], -.02), np.broadcast_to(c[:, None], (9, 40, 4)), close=True)
    for i in range(short):
        spike(m, pal, 22 + i * 360 / max(short, 1) + (3 if i % 2 else -3), .44 + .16 * ((i * 5) % 8) / 7, width * .5, -.01, tones=('blue', 'sky', 'pale'))
    for i, (d, n) in enumerate(diagonal):
        spike(m, pal, d, n, width * .6, 0, tones=('blue', 'cyan', 'white'), broken=i < broken)
    for d, n in long:
        spike(m, pal, d, n, width * (.78 if d % 180 == 0 else 1), .01, tones=('blue', 'cyan', 'white'), concave=.2)
    a = np.linspace(0, TAU, 25)[:-1]
    m.poly(polar(np.full(24, .17), a, .025), paint(pal, 'white'))
    return m


def burst(pal, rays=((90, 1., .24), (127, 1., .22), (58, .99, .16), (76, .83, .2), (25, .8, .18), (107, .68, .24), (59, .63, .26), (136, .6, .24), (150, .62, .2), (40, .55, .24), (12, .55, .18), (168, .55, .18), (3, .5, .16), (177, .5, .16)),
          back=((98, .92), (83, .9), (118, .82), (46, .9), (142, .78), (66, .95), (160, .7), (18, .74)), glow=.55, broken=3):
    """Fan of uneven spikes standing on the floor, height 1. Turn it to the camera round y. broken: the ray with a loose needle, 0 for none."""
    m = Mesh()
    if glow:
        r, a = np.linspace(0, 1.05, 10), np.linspace(0, math.pi, 33)
        c = np.stack([paint(pal, 'glow', glow * (1 - x / 1.05) ** 1.8) for x in r])
        m.grid(polar(r[:, None], a[None], -.03), np.broadcast_to(c[:, None], (10, 33, 4)))
    for d, n in back:
        spike(m, pal, d, n, .17, -.02, tones=('sky', 'cyan'))
    for tone in range(3):  # All borders first, then all the light: the spikes melt together at the base.
        for i, (d, n, w) in enumerate(rays):
            spike(m, pal, d, n, w * 1.12, 0, tone, ('cyan', 'pale', 'white'), broken=i == broken - 1, concave=.05, inset=.17)
    a = np.linspace(0, math.pi, 17)
    m.poly(polar(np.full(17, .06), a, .03), paint(pal, 'white'))
    return m


def tail(pal, spikes=7, length=1., spread=.62, width=.24, hooks=2, seed=5):
    """Speed spikes that leave a ball of radius 1/6 toward -x. Uneven lengths; the outer ones bend out and may hook."""
    rng = np.random.default_rng(seed)
    m = Mesh()
    k = 20
    x = np.linspace(0, 1, k)
    lines = []
    for i in range(spikes):
        t = (i / max(spikes - 1, 1) - .5) * 2
        n = length * (1 - .34 * abs(t)) * (1. if i % 2 else .68) * rng.uniform(.9, 1.05)
        y = t * .12 + (t + rng.uniform(-.12, .12)) * spread * n * x ** 1.35 * .5
        w = width * (1 - .35 * abs(t)) * rng.uniform(.8, 1.15) * (1 - x) ** .9 * (.55 + .45 * np.sin(np.clip(x * 3, 0, 1) * math.pi / 2)) + .001
        c = np.stack([-n * x, y, np.zeros(k)], -1)
        lines.append((c, w, 1 - x))
        if abs(t) > .5 and i // 2 < hooks + 2:  # A hooked barb that splits from the spike.
            h = np.linspace(0, 1, 12)
            at = np.array([-n * .42, np.interp(.42, x, y), 0])
            q = at + np.stack([-n * .4 * h, math.copysign(1, t) * n * .12 * h ** 1.8, h * 0], -1)
            lines.append((q, width * .42 * np.sin(np.clip(h * 5, 0, 1) * math.pi / 2) * (1 - h) ** .8 + .001, .58 - h * .4))
    fade = lambda name, far: lambda v: (1 - v) * paint(pal, name) + v * paint(pal, far, .9)
    for z, (v0, v1, tone) in enumerate([(0, 1, fade('sky', 'blue')), (.13, .87, fade('cyan', 'sky')), (.25, .75, lambda v: ramped(pal, v))]):
        for c, w, u in lines:
            strip(m, c + [0, 0, z * .006], np.tile([0., 1., 0.], (len(c), 1)), w, [(v0, v1, tone)], u=np.clip(u, 0, 1))
    return m


def ramped(pal, v):
    return np.append(ramp(pal, v, ['white', 'white', 'pale', 'cyan', 'sky'], [0, .3, .5, .75, 1]), 1)


def bow(pal, sweep=150., thick=.1):
    """Pressure crescent in front of a moving ball: radius 1, opening to -x."""
    n = 40
    u = np.linspace(0, 1, n)
    a = np.radians(-sweep / 2 + u * sweep)
    c = polar(np.ones(n), a) * [.72, 1, 1]
    c[:, 0] -= .55 * np.abs(np.sin(a)) ** 3
    side = unit(np.cross(np.gradient(c, axis=0), [0, 0, 1.]))
    w = thick * np.sin(u * math.pi) ** 1.1 + .002
    m = Mesh()
    strip(m, c, side, w, [(0, .3, lambda x: paint(pal, 'blue', .85)), (.3, .72, lambda x: paint(pal, 'cyan')), (.72, 1, lambda x: paint(pal, 'white'))])
    return m


# --- debris -----------------------------------------------------------------

def solid(m, v, faces, tone):
    """Flat faces with light baked from the upper left."""
    mid = v.mean(0)
    light = unit(np.array([-.45, .75, .5]))
    for f in faces:
        p = v[list(f)]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        if np.dot(n, p.mean(0) - mid) < 0:
            p, n = p[::-1], -n
        m.poly(p, tone(float(np.dot(unit(n), light)), p.mean(0)))


def rock(pal, aspect=.45, seed=1, edge=True):
    """Long faceted stone, length 1."""
    rng = np.random.default_rng(seed)
    rows, k = [], 5
    for x, r in ((-.5, .3), (-.22, .95), (.2, 1.), (.5, .35)):
        a = (np.arange(k) + rng.uniform(-.2, .2, k)) / k * TAU
        q = r * rng.uniform(.82, 1.12, k) * aspect / 2
        rows.append(np.stack([np.full(k, x) + rng.uniform(-.06, .06, k), q * np.sin(a), q * np.cos(a) * .85], -1))
    v = np.concatenate(rows)
    faces = [[0, 1, 2, 3, 4], [15, 16, 17, 18, 19]]
    for i in range(3):
        for j in range(k):
            faces.append([i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j])
    lit, dark = rgb(pal['rockLit']), rgb(pal['rockDark'])
    m = Mesh()

    def tone(s, p):
        c = dark + (lit - dark) * np.clip(np.floor((s * .5 + .5) * 5) / 4, 0, 1)
        return np.append(c + (rgb(pal['cyan']) * .1 if edge and s > .82 else 0), 1)
    solid(m, v, faces, tone)
    return m


def crystal(pal, aspect=.4):
    """Double pyramid, length 1 along x, brighter at one tip."""
    h = aspect / 2
    v = np.array([[.5, 0, 0], [-.5, 0, 0], [.1, h, 0], [.1, 0, h], [.1, -h, 0], [.1, 0, -h]])
    faces = [[e, 2 + i, 2 + (i + 1) % 4] for e in (0, 1) for i in range(4)]
    m = Mesh()
    solid(m, v, faces, lambda s, p: paint(pal, ['bandDark', 'band', 'sky', 'pale'][int(np.clip((s + 1) * 2, 0, 3))]))
    return m


def kite(pal, aspect=.38):
    """Flat spark, length 1 along x."""
    m = Mesh()
    for z, k, name in ((0, 1., 'sky'), (.004, .66, 'white')):
        h = aspect / 2 * k
        m.poly(np.array([[.5 * k, 0, z], [.08, h, z], [-.5 * k, 0, z], [.08, -h, z]]), paint(pal, name))
    return m


def cracks(pal, arms=6, seed=8):
    """Jagged dark lines on the floor, reach 1."""
    rng = np.random.default_rng(seed)
    m = Mesh()

    def branch(p, a, n, w, depth):
        k = 5
        pts = [np.array(p, float)]
        for i in range(k):
            a += rng.uniform(-.45, .45)
            pts.append(pts[-1] + np.array([math.cos(a), math.sin(a)]) * n / k)
            if depth and i in (1, 3):
                branch(pts[-1], a + rng.choice([-1, 1]) * rng.uniform(.5, .9), n * .4, w * .55, depth - 1)
        q = np.array(pts)
        s = np.stack([-np.gradient(q[:, 1]), np.gradient(q[:, 0])], -1)
        s = s / np.linalg.norm(s, axis=1, keepdims=True) * (w * np.linspace(1, 0, k + 1))[:, None] / 2
        rows = np.stack([q - s, q + s], 1)
        m.cells(np.stack([rows[..., 0], np.zeros((k + 1, 2)), rows[..., 1]], -1), paint(pal, 'crack'))
    for i in range(arms):
        branch([0, 0], (i + rng.uniform(-.25, .25)) / arms * TAU, rng.uniform(.65, 1.), .05, 1)
    return m


def crescent(pal, sweep=150., thick=.3, peak=.5, teeth=0, tooth=.12, lean=.5, glow=.35, seed=1):
    """Clean blade centred on the top, in flat bands. Radius 1 is the middle of the blade; the outer edge is near 1 + thick / 2. teeth: flames on the outer edge; lean above 0 points to the left end, below 0 to the right. peak: where it is widest."""
    rng = np.random.default_rng(seed)
    m = Mesh()
    n = 64
    peak = min(max(peak, .05), .95)

    def path(x):
        return np.radians(90 + sweep / 2 - np.asarray(x) * sweep)

    def wide(x):
        x = np.asarray(x, float)
        return thick * np.sin(np.clip(np.where(x < peak, x / peak, (1 - x) / (1 - peak)), 0, 1) * math.pi / 2) ** .9
    u = np.linspace(0, 1, n)
    if glow:
        spread = np.linspace(-1, 1, 15)
        side = np.where(spread > 0, thick * .6 + (tooth * 1.3 if teeth else 0), thick * .6)
        m.grid(polar(1 + spread * (wide(u)[:, None] * .5 + side * taper(u, .3, .3)[:, None]), path(u)[:, None], -.01),
               np.stack([paint(pal, 'glow', glow * (1 - abs(x)) ** 1.6 * 1.6 if abs(x) > .25 else glow) for x in spread])[None], u[:, None])
    for i, name in enumerate(['deep', 'sky', 'cyan', 'white']):
        cut = i * .045
        x = np.linspace(cut, 1 - cut, n)
        w = np.maximum(wide((x - cut) / (1 - 2 * cut)) * (1 - i * .24), 0) + .001
        mid = 1 + thick * .03 * i
        strip(m, polar(np.full(n, mid), path(x), i * .006), polar(np.ones(n), path(x)), w, [(0, 1, lambda v, name=name: paint(pal, name))], u=x)
    for i in range(teeth):
        x = .06 + .86 * (i + rng.uniform(.1, .9)) / teeth
        half = .5 / teeth * rng.uniform(.7, 1.2)
        size = tooth * rng.uniform(.5, 1.2) * (.45 + .55 * float(wide(x)) / thick)
        for j, name in enumerate(['deep', 'sky', 'cyan']):  # Each flame carries the bands of the blade.
            k, base = 1 - j * .3, .42 - j * .1
            q = [polar(1 + float(wide(at)) * base, float(path(at)), .001 + j * .006) for at in (max(x - half * k, 0), min(x + half * k, 1))]
            tip = polar(1 + float(wide(x)) * (.5 - j * .1) + size * k ** 1.5, float(path(x - lean * half * 2 * k)), .001 + j * .006)
            m.add(np.array([q[0], q[1], tip]), [[0, 1, 2]], paint(pal, name), x)
    return m


def disc(pal, color='cyan', edge='sky', rim=.12):
    """Flat round ball of radius 1 in two tones. Stack several with a rising bias."""
    a = np.arange(64) / 64 * TAU
    m = Mesh()
    m.poly(polar(np.ones(64), a), paint(pal, edge))
    if rim < 1:
        m.poly(polar(np.full(64, 1 - max(rim, 0)), a, .001), paint(pal, color))
    return m


SHAPES = {f.__name__: f for f in (core, shell, halo, ribbon, orbit, arc, slash, hoop, ring, flare, burst, tail, bow, rock, crystal, kite, cracks, crescent, disc)}
SOLID = {'core', 'rock', 'crystal'}


def make(shape, pal, params):
    if shape not in SHAPES:
        raise ValueError('Unknown shape ' + shape + '. Use ' + ', '.join(SHAPES))
    params = dict(params)
    if 'rays' in params or 'diagonal' in params:
        params.setdefault('broken', 0)  # The loose needle belongs to the built-in lists.
    try:
        with np.errstate(all='ignore'):
            data = SHAPES[shape](pal, **params).arrays()
    except Exception as e:
        raise ValueError('%s cannot be built with these options (%s)' % (shape, e)) from None
    if not len(data[1]) or not all(np.isfinite(x).all() for x in data):
        raise ValueError(shape + ' gives an empty or broken mesh with these options')
    return data
