"""The timeline of a compiled effect: where every actor is at a given moment. Same steps as fx.cjs."""
import math

import numpy as np

SOFT = .08  # Length of the soft edge when a piece is drawn on or erased.
BIAS = .004  # One layer step toward the camera.
EASE = {
    'linear': lambda x: x, 'in': lambda x: x ** 3, 'out': lambda x: 1 - (1 - x) ** 3, 'inout': lambda x: x * x * (3 - 2 * x),
    'back': lambda x: 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2, 'step': lambda x: 0.}


def sample(keys, t):
    if t <= keys[0][0]:
        return np.asarray(keys[0][1], float)
    for a, b in zip(keys, keys[1:]):
        if t < b[0]:
            x = EASE[b[2]]((t - a[0]) / (b[0] - a[0]))
            return np.asarray(a[1], float) + (np.asarray(b[1], float) - np.asarray(a[1], float)) * x
    return np.asarray(keys[-1][1], float)


def line(keys, t):
    """Straight between keys [time, value]."""
    times = [k[0] for k in keys]
    return np.array([np.interp(t, times, [k[1][i] for k in keys]) for i in range(len(keys[0][1]))])


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


def turn(deg):
    x, y, z = np.radians(deg)
    a = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    b = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    c = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return a @ b @ c


def anchor(fx, a, t):
    name = a['anchor']
    p = fx['path']
    cast, hit = np.array(p['cast'], float), np.array(p['hit'], float)
    if name == 'cast':
        return cast
    if name == 'hit':
        return hit
    if name == 'feet':  # The floor where the character stands.
        return np.zeros(3)
    if name in fx.get('body', {}).get('points', {}):  # A part of the body.
        return line(fx['body']['points'][name], t)
    start, end = p['time']
    k = a['along'] if 'along' in a else 0. if t <= start else 1. if t >= end else (t - start) / (end - start)
    q = cast + (hit - cast) * k
    q[1] = hit[1] if name == 'ground' else q[1] + p['arc'] * 4 * k * (1 - k)
    return q


def face(kind, to):
    """Columns x, y, z of a frame turned to the camera."""
    x, y, z = np.eye(3)
    if kind == 'camera':
        z = unit(to)
        side = np.cross([0, 1, 0], z)
        x = unit(side) if np.linalg.norm(side) > 1e-4 else x
        y = np.cross(z, x)
    elif kind == 'x':
        flat = to * [0, 1, 1]
        z = unit(flat) if np.linalg.norm(flat) > 1e-4 else z
        y = np.cross(z, x)
    elif kind == 'y':
        flat = to * [1, 0, 1]
        z = unit(flat) if np.linalg.norm(flat) > 1e-4 else z
        x = np.cross(y, z)
    return np.stack([x, y, z], 1)


def held(fx, name, t):
    """How the part of the body that holds a piece is turned: columns x, y, z."""
    keys = fx['body']['turns'][name]
    x, y, z, w = unit(line(keys, t))
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def pose(fx, a, t, eye):
    t0, t1 = a['at']
    if t < t0 or t >= t1:
        return None
    age = t - t0
    move = min(age, a['land']) if 'land' in a else age  # A thrown piece rests where it hit the floor.
    drag = a.get('drag', 0)
    p = anchor(fx, a, min(t, t0 + move)) + (sample(a['slide'], t) if 'slide' in a else np.array(a['pos'])) + np.array(a['vel']) * ((1 - math.exp(-drag * move)) / drag if drag else move)
    p[1] -= .5 * a['gravity'] * move * move
    to = eye - p
    f = held(fx, a['anchor'], t) if a.get('hold') else face(a['face'], to)
    size = np.maximum(sample(a['scale'], t), 1e-5)
    if 'to' in a:  # Stretched from one anchor to the other, turned to the camera.
        span = anchor(fx, {'anchor': a['to']}, t) - p
        if np.linalg.norm(span) > 1e-4:
            x = unit(span)
            z = to - x * (to @ x)
            z = unit(z) if np.linalg.norm(z) > 1e-4 else unit(np.cross(x, [0, 1, 0]))
            f = np.stack([x, np.cross(z, x), z], 1)
            size = size * [np.linalg.norm(span), 1, 1]
    spin = np.array(a['spin']) * move
    p = p + f @ np.array(a['shift']) + unit(to) * a['bias'] * BIAS
    m = np.eye(4)
    m[:3, :3] = f @ turn((sample(a['roll'], t) if 'roll' in a else np.array(a['rot'])) + spin) @ np.diag(size)
    m[:3, 3] = p
    return {'matrix': m, 'age': age, 'alpha': float(sample(a['alpha'], t)), 'tint': sample(a['tint'], t).tolist(),
            'wipe': float(sample(a['wipe'], t)) if 'wipe' in a else 1., 'erase': float(sample(a['erase'], t)) if 'erase' in a else 0.}


def camera(shot, fov):
    if 'lens' in shot:  # The camera of the scene.
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = np.array(shot['lens']['turn']).T, shot['lens']['eye']
        return m[:3, 3].copy(), m
    y, p = math.radians(shot['yaw']), math.radians(shot['pitch'])
    away = np.array([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
    look = np.array(shot['look'], float)
    eye = look + away * shot['height'] / 2 / math.tan(fov / 2)
    m = np.eye(4)
    m[:3, :3] = face('camera', away)
    m[:3, 3] = eye
    return eye, m
