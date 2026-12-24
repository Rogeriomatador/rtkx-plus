"""Build effect pieces and preview shots from a compiled recipe, in a separate background Blender.

blender --background --factory-startup --python-exit-code 1 --python fx_build.py -- fx.json OUT [glb] [fbx] [shots]
"""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fx_shapes as shapes  # noqa: E402
import fx_models  # noqa: E402, F401  Adds its shapes to the list.
import fx_screen as screen  # noqa: E402
import fx_textures as textures  # noqa: E402
import fx_time as clock  # noqa: E402

AXES = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # Recipe (x, y, z) -> Blender (x, -z, y).


def mesh(name, v, f, c, u, w):
    me = bpy.data.meshes.new(name)
    used, f = np.unique(f, return_inverse=True)
    f = f.reshape(-1, 3)
    v, c, u, w = v[used], c[used], u[used], w[used]
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', (v @ AXES.T).astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    uv = np.stack([u, w], 1)[f.ravel()]
    me.uv_layers.new(name='UVMap').uv.foreach_set('vector', uv.astype(np.float32).ravel())
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([shapes.linear(c[:, :3]), c[:, 3:]], 1).astype(np.float32).ravel())
    me.color_attributes.active_color = layer
    return me


def chunks(piece, data):
    """The parts of a piece in Roblox, which has no shader: (tag, u0, u1, faces, soft, layer).

    Roblox draws the triangles of a transparent mesh in its own order, so blue could cover white. The opaque
    triangles go apart from the soft glow: they are drawn first, with depth. A puff is often half transparent and
    keeps its flat tones only as one mesh for each tone.
    """
    v, f, c, u, _ = data
    n = piece.get('cuts', 1)
    k = np.minimum((u[f].mean(1) * n).astype(int), n - 1)
    full = (c[f][:, :, 3] > .995).all(1)
    out = []
    for i in range(n):
        tag, here = '_%d' % (i + 1) if n > 1 else '', k == i
        a, b = f[here & full], f[here & ~full]
        if piece['solid'] or not len(a) or not len(b):
            a, b = f[here], f[:0]
        soft = not piece['solid'] and not full[here].any()
        if piece['shape'] == 'puff' and not soft and len(a):
            tones, first, of = np.unique(np.round(c[a][:, 0, :3] * 255), axis=0, return_index=True, return_inverse=True)
            rank = np.minimum(np.argsort(np.argsort(first)), 4)[of.ravel()]
            for r in range(rank.max() + 1):
                out.append((tag + ('_tone%d' % r if r else ''), i / n, (i + 1) / n, a[rank == r], False, r))
        elif len(a):
            out.append((tag, i / n, (i + 1) / n, a, soft, 0))
        if len(b):
            out.append((tag + '_glow', i / n, (i + 1) / n, b, True, 0))
    return out


def corners(data, part, whole):
    """Tiny triangles at the ends of the box of the whole piece, so all its tones have the same center."""
    v, _, c, u, w = data
    box = v[np.unique(whole)]
    low, high = box.min(0), box.max(0)
    side = np.maximum(high - low, .002) * 1e-3
    new = np.concatenate([low + side * [[0, 0, 0], [1, 0, 0], [0, 1, 1]], high - side * [[0, 0, 0], [1, 0, 0], [0, 1, 1]]])
    n, paint = len(v), c[part[0, 0]]
    return (np.concatenate([v, new]), np.concatenate([part, [[n, n + 1, n + 2], [n + 3, n + 4, n + 5]]]),
            np.concatenate([c, np.tile(paint, (6, 1))]), np.concatenate([u, np.zeros(6)]), np.concatenate([w, np.zeros(6)]))


def material(name, solid, add, flow=None):
    m = bpy.data.materials.new(name)
    m.surface_render_method = 'DITHERED' if solid else 'BLENDED'
    m.use_backface_culling = False
    t = m.node_tree
    t.nodes.clear()
    new, link = t.nodes.new, t.links.new
    color, uv, info, out = new('ShaderNodeVertexColor'), new('ShaderNodeUVMap'), new('ShaderNodeObjectInfo'), new('ShaderNodeOutputMaterial')
    color.layer_name = 'Color'

    def math_node(op, a, b=None, c=None):
        n = new('ShaderNodeMath')
        n.operation = op
        for i, x in enumerate((a, b, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                link(x, n.inputs[i])
        return n.outputs[0]

    def prop(key):
        n = new('ShaderNodeAttribute')
        n.attribute_type, n.attribute_name = 'OBJECT', key
        return n.outputs['Fac']

    def soft(x):
        n = new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        n.inputs['From Max'].default_value = clock.SOFT
        link(x, n.inputs['Value'])
        return n.outputs['Result']
    split = new('ShaderNodeSeparateXYZ')
    link(uv.outputs['UV'], split.inputs[0])
    head = soft(math_node('SUBTRACT', math_node('MULTIPLY', prop('wipe'), 1 + clock.SOFT), split.outputs[0]))
    back = soft(math_node('SUBTRACT', split.outputs[0], math_node('SUBTRACT', math_node('MULTIPLY', prop('erase'), 1 + clock.SOFT), clock.SOFT)))
    alpha = math_node('MULTIPLY', math_node('MULTIPLY', color.outputs['Alpha'], info.outputs['Alpha']), math_node('MULTIPLY', head, back))
    tint = new('ShaderNodeMix')
    tint.data_type, tint.blend_type = 'RGBA', 'MULTIPLY'
    tint.inputs[0].default_value = 1
    link(color.outputs['Color'], tint.inputs[6])
    link(info.outputs['Color'], tint.inputs[7])
    paint = tint.outputs[2]
    if flow:  # Light that runs over the piece.
        img, move, look = new('ShaderNodeTexImage'), new('ShaderNodeCombineXYZ'), new('ShaderNodeMix')
        img.image, img.extension, img.interpolation = picture(flow['texture']), 'REPEAT', 'Linear'
        for i in (0, 1):
            link(math_node('SUBTRACT', math_node('MULTIPLY', split.outputs[i], flow['tile'][i]), math_node('MULTIPLY', prop('age'), flow['speed'][i])), move.inputs[i])
        link(move.outputs[0], img.inputs[0])
        run = math_node('MINIMUM', math_node('MULTIPLY', img.outputs[0], flow['strength']), 1)
        look.data_type = 'RGBA'
        link(run, look.inputs[0])
        link(paint, look.inputs[6])
        look.inputs[7].default_value = (*shapes.linear(np.array(flow['color'])), 1)
        paint = look.outputs[2]
        if flow['cut']:
            alpha = math_node('MULTIPLY', alpha, run)
    glow, clear = new('ShaderNodeEmission'), new('ShaderNodeBsdfTransparent')
    link(paint, glow.inputs['Color'])
    if add:
        link(alpha, glow.inputs['Strength'])
        mix = new('ShaderNodeAddShader')
        link(clear.outputs[0], mix.inputs[0])
        link(glow.outputs[0], mix.inputs[1])
    else:
        mix = new('ShaderNodeMixShader')
        link(alpha, mix.inputs[0])
        link(clear.outputs[0], mix.inputs[1])
        link(glow.outputs[0], mix.inputs[2])
    link(mix.outputs[0], out.inputs['Surface'])
    return m


def picture(name):
    if name not in bpy.data.images:
        g = textures.make(name)
        im = bpy.data.images.new(name, g.shape[1], g.shape[0], is_data=True)
        im.pixels.foreach_set(np.repeat(g[..., None], 4, 2).astype(np.float32).ravel())
        im.update()
    return bpy.data.images[name]


def place(ob, m, camera=False):
    b = np.eye(4)
    b[:3, :3] = AXES @ m[:3, :3] @ (np.eye(3) if camera else AXES.T)  # A camera keeps its own axes.
    b[:3, 3] = AXES @ m[:3, 3]
    from mathutils import Matrix
    ob.matrix_world = Matrix(b.tolist())


def stage(fx):
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    s.eevee.taa_render_samples = 24
    s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'
    im = s.render.image_settings
    im.media_type, im.file_format, im.color_mode, im.color_depth = 'IMAGE', 'PNG', 'RGB', '8'
    s.world = bpy.data.worlds.new('World')
    s.world.color = (0, 0, 0)
    bg = shapes.linear(shapes.rgb(fx['palette']['background']))
    back = s.world.node_tree.nodes.get('Background') if s.world.node_tree else None
    if back is None:
        t = s.world.node_tree
        back, out = t.nodes.new('ShaderNodeBackground'), t.nodes.new('ShaderNodeOutputWorld')
        t.links.new(back.outputs[0], out.inputs[0])
    back.inputs[0].default_value = (*bg, 1)
    back.inputs[1].default_value = 1
    g = bpy.data.node_groups.new('Comp', 'CompositorNodeTree')
    g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    layers, glare, out = g.nodes.new('CompositorNodeRLayers'), g.nodes.new('CompositorNodeGlare'), g.nodes.new('NodeGroupOutput')
    layers.scene = s
    for k, v in dict(Type='Bloom', Quality='High', Threshold=.5, Strength=.28, Size=.45, Tint=(.25, .55, 1, 1)).items():
        glare.inputs[k].default_value = v
    g.links.new(layers.outputs['Image'], glare.inputs['Image'])
    g.links.new(glare.outputs['Image'], out.inputs['Image'])
    s.compositing_node_group = g
    cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    cam.data.sensor_fit = 'VERTICAL'  # Before the angle, which follows the fitted side.
    cam.data.angle = math.radians(24)
    cam.data.clip_start, cam.data.clip_end = .01, 1000
    s.collection.objects.link(cam)
    s.camera = cam
    return s, cam


def fit(fx, built, shots):
    """The smallest view that holds what is seen in these shots. Soft light and tiny sparks do not count."""
    low, high, first = np.full(2, np.inf), np.full(2, -np.inf), shots[0]
    eye, view = clock.camera(first, math.radians(24))
    look = np.array(first['look'], float)
    for shot in shots:
        for part in shot.get('doll', []):
            p = (np.array(part[1]) - look) @ view[:3, :2]
            low, high = np.minimum(low, p - .09), np.maximum(high, p + .09)
        for a in fx['actors']:
            if fx['pieces'][a['piece']].get('back') or shot['fit'] == 'body' or 'only' in shot and a['piece'] not in shot['only'] or fx['pieces'][a['piece']]['add'] and len(fx['pieces']) > 1 and 'only' not in shot:
                continue
            state = clock.pose(fx, a, shot['time'], eye)
            if state is None or state['alpha'] < .12:
                continue
            v = built[a['piece']][0]
            solid = built[a['piece']][2][:, 3] > .3
            v = v[solid] if solid.any() and not fx['pieces'][a['piece']]['add'] else v
            p = ((v @ state['matrix'][:3, :3].T + state['matrix'][:3, 3]) - look) @ view[:3, :2]
            if np.ptp(p, axis=0).max() > .12 or 'only' in shot:
                low, high = np.minimum(low, p.min(0)), np.maximum(high, p.max(0))
    if not np.isfinite(low).all():
        return
    size, mid = high - low, (high + low) / 2
    aspect = first['size'][0] / first['size'][1]
    tall = float(np.clip(max(size[1], size[0] / aspect, .1) * 1.22, .2, 12))
    for shot in shots:
        shot['look'], shot['height'] = (look + view[:3, :2] @ mid).tolist(), tall


def write(text, view, eye, shot):
    """The name or the time, at the top left of the picture."""
    curve = bpy.data.curves.new('label', 'FONT')
    curve.body, curve.size, curve.align_y = text, shot['height'] * .06 * .1, 'TOP'
    m = bpy.data.materials.new('label')
    n = m.node_tree.nodes
    n.clear()
    light, out = n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial')
    light.inputs[0].default_value = (.35, .38, .45, 1)
    m.node_tree.links.new(light.outputs[0], out.inputs['Surface'])
    curve.materials.append(m)
    ob = bpy.data.objects.new('label', curve)
    # Close to the camera, so nothing stands before it.
    away, half = float(np.linalg.norm(eye - np.array(shot['look']))) * .1, shot['height'] * .05
    where = view.copy()
    where[:3, 3] = eye - view[:3, 2] * away + view[:3, 0] * -half * .95 * shot['size'][0] / shot['size'][1] + view[:3, 1] * half * .95
    place(ob, where, True)
    return ob


def doll_mesh(kind):
    """One part of the preview figure, from its joint down. Height of the figure = 1."""
    def tube(rows, n=14):  # Rows: y, half width x, half width z, centre x.
        v, f = [], []
        for y, a, b, x in rows:
            for i in range(n):
                t = i / n * math.tau
                v.append([x + a * math.cos(t), y, b * math.sin(t)])
        for r in range(len(rows) - 1):
            for i in range(n):
                p, q = r * n + i, r * n + (i + 1) % n
                f += [[p, q, p + n], [q, q + n, p + n]]
        for r in (0, len(rows) - 1):
            v.append([rows[r][3], rows[r][0], 0])
            f += [[len(v) - 1, r * n + i, r * n + (i + 1) % n] for i in range(n)]
        return v, f

    def limb(long, a, b, bulge=1.12):
        return tube([(a * .9 * math.cos(t), a * math.sin(t) + 1e-4, a * math.sin(t) + 1e-4, 0) for t in np.linspace(0, math.pi / 2, 5)[:-1]] +
                    [(-long * u, a + (b - a) * u + a * (bulge - 1) * math.sin(u * math.pi), a + (b - a) * u + a * (bulge - 1) * math.sin(u * math.pi), 0) for u in np.linspace(0, 1, 7)] +
                    [(-long - b * .9 * math.sin(t), b * math.cos(t) + 1e-4, b * math.cos(t) + 1e-4, 0) for t in np.linspace(0, math.pi / 2, 5)[1:]])
    if kind == 'hips':
        return tube([(.085, .052, .07, 0), (.05, .058, .078, 0), (0, .064, .09, 0), (-.035, .062, .088, 0), (-.065, .04, .055, 0)])
    if kind == 'chest':
        return tube([(-.01, .05, .068, 0), (.05, .056, .078, .004), (.11, .066, .1, .008), (.165, .066, .118, .004), (.195, .05, .105, 0), (.212, .03, .045, 0), (.24, .024, .024, .004)])
    if kind == 'head':
        return tube([(.09 + .083 * math.sin(t), (.066 if t > 0 else .058) * math.cos(t) + 1e-4, .056 * math.cos(t) + 1e-4, .012 + .008 * math.sin(-t)) for t in np.linspace(-math.pi / 2, math.pi / 2, 12)])
    if kind == 'foot':
        return tube([(.03, .02, .02, -.005), (.012, .036, .025, .012), (-.012, .058, .03, .03), (-.034, .074, .034, .04), (-.045, .074, .034, .04)])
    return limb(*{'upper': (.165, .034, .026), 'lower': (.132, .027, .019), 'hand': (.05, .022, .017), 'thigh': (.237, .05, .035), 'shin': (.225, .036, .022)}[kind])


def doll_material(fx):
    """Three flat tones and an edge in the color of the effect."""
    m = bpy.data.materials.new('doll')
    m.use_backface_culling = False
    t = m.node_tree
    t.nodes.clear()
    new, link = t.nodes.new, t.links.new
    shape, dot, ramp, light, out = new('ShaderNodeNewGeometry'), new('ShaderNodeVectorMath'), new('ShaderNodeValToRGB'), new('ShaderNodeEmission'), new('ShaderNodeOutputMaterial')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = (.35, -.6, .72)
    link(shape.outputs['Normal'], dot.inputs[0])
    link(dot.outputs['Value'], ramp.inputs[0])
    bar = ramp.color_ramp
    bar.interpolation = 'EASE'
    dark, light_tone = np.array([.075, .085, .125]), np.array([.36, .4, .52])
    for i, (place_, k) in enumerate([(0., 0.), (.3, .3), (.78, 1.)]):
        e = bar.elements[i] if i < 2 else bar.elements.new(place_)
        e.position, e.color = place_, (*shapes.linear(dark + (light_tone - dark) * k), 1)
    # In a dark place the body goes dark and keeps the line of light at its edge.
    rim, mix, info, dim = new('ShaderNodeLayerWeight'), new('ShaderNodeMix'), new('ShaderNodeObjectInfo'), new('ShaderNodeMix')
    rim.inputs[0].default_value = .22
    dim.data_type, dim.blend_type, dim.inputs[0].default_value = 'RGBA', 'MULTIPLY', 1
    link(ramp.outputs[0], dim.inputs[6])
    link(info.outputs['Color'], dim.inputs[7])
    mix.data_type = 'RGBA'
    link(rim.outputs['Facing'], mix.inputs[0])
    link(dim.outputs[2], mix.inputs[6])
    mix.inputs[7].default_value = (*shapes.linear(shapes.rgb(fx['palette']['sky'])), 1)
    link(mix.outputs[2], light.inputs[0])
    link(light.outputs[0], out.inputs['Surface'])
    return m


def doll(fx, shot, cache):
    made = []
    for name, at, (x, y, z, w) in shot['doll']:
        kind = name.rstrip('RL')
        if kind not in cache:
            v, f = doll_mesh(kind)
            me = bpy.data.meshes.new('doll_' + kind)
            me.from_pydata((np.array(v) @ AXES.T).tolist(), [], f)
            import bmesh
            b = bmesh.new()
            b.from_mesh(me)
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            b.to_mesh(me)
            b.free()
            me.shade_smooth()
            cache.setdefault('material', doll_material(fx))
            me.materials.append(cache['material'])
            cache[kind] = me
        m = np.eye(4)
        m[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
        m[:3, 3] = at
        ob = bpy.data.objects.new(name, cache[kind])
        place(ob, m)
        made.append(ob)
    return made


def finer(data, tile, most=7000):
    """More vertices for a piece with running light: in Roblox the light is in their colors. Only long edges split."""
    v, f, c, u, w = data
    flat = np.stack([u * tile[0], w * tile[1] * .5], 1)
    p, q = (flat[f[:, i]] - flat[f[:, 0]] for i in (1, 2))
    size = max(np.sqrt(np.abs(p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum() * 1.6 / most), 1 / 90)
    for _ in range(40):
        sides = np.stack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1)
        long = np.linalg.norm(flat[sides[..., 0]] - flat[sides[..., 1]], axis=2)
        cut = long > size
        if not cut.any():
            break
        if len(f) + cut.sum() > most:  # Too many: only the longer ones.
            size *= 1.2
            continue
        edge, back = np.unique(np.sort(sides[cut], 1), axis=0, return_inverse=True)
        mid = np.full(cut.shape, -1)
        mid[cut] = back.reshape(-1) + len(v)
        v, c, u, w, flat = (np.concatenate([q, (q[edge[:, 0]] + q[edge[:, 1]]) / 2]) for q in (v, c, u, w, flat))
        new = [f[~cut.any(1)]]
        three = cut.all(1)
        a, b, d = f[three].T
        x, y, z = mid[three].T
        new += [np.stack(q, 1) for q in ((a, x, z), (x, b, y), (z, y, d), (x, y, z))]
        for i in range(3):  # Turned so that the side i comes first.
            j, k = (i + 1) % 3, (i + 2) % 3
            one = cut[:, i] & ~cut[:, j] & ~cut[:, k]
            a, b, d, x = f[one, i], f[one, j], f[one, k], mid[one, i]
            new += [np.stack(q, 1) for q in ((a, x, d), (x, b, d))]
            two = cut[:, i] & cut[:, j] & ~cut[:, k]
            a, b, d, x, y = f[two, i], f[two, j], f[two, k], mid[two, i], mid[two, j]
            new += [np.stack(q, 1) for q in ((x, b, y), (a, x, y), (a, y, d))]
        f = np.concatenate(new)
    return v, f, c, u, w


def neon(c):
    """Colors for Roblox: Neon shows about 3.9 * color ^ 2.1, measured in Studio. This is the opposite, so the color comes out as painted.
    Only what is nearly white stays stronger, and glows."""
    c = np.array(c, float)
    k = np.clip((c[:, :3].min(1) - .8) / .2, 0, 1)
    c[:, :3] = np.clip((c[:, :3] / 3.9) ** (1 / 2.1) * (1 + .75 * k * k * (3 - 2 * k))[:, None], 0, 1)
    return c


def floor(fx, x, far=False):
    m = shapes.Mesh()
    base = shapes.paint(fx['palette'], 'floor')
    line = np.append(np.clip(base[:3] * 1.45, 0, 1), 1)
    wide, near, back, n = (40, 40, -40, 61) if far else (9, 6, -1.6, 14)
    m.add([[x - wide, -.012, near], [x + wide, -.012, near], [x + wide, -.012, back], [x - wide, -.012, back]], [[0, 1, 2], [0, 2, 3]], base)
    for i in range(-n, n + 1):
        m.add([[x + i * .65 - .004, -.01, near], [x + i * .65 + .004, -.01, near], [x + i * .65 + .004, -.01, back], [x + i * .65 - .004, -.01, back]], [[0, 1, 2], [0, 2, 3]], line)
    for i in range(*((-n, n + 1) if far else (-9, 3))):
        z = -i * .65
        m.add([[x - wide, -.01, z], [x + wide, -.01, z], [x + wide, -.01, z - .009], [x - wide, -.01, z - .009]], [[0, 1, 2], [0, 2, 3]], line)
    ob = bpy.data.objects.new('floor', mesh('floor', *m.arrays()))
    return ob


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    source, out, jobs = args[0], args[1], set(args[2:])
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('Use --background --factory-startup without a file')
    with open(source, encoding='utf-8') as f:
        fx = json.load(f)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    built, report = {}, {}
    sliced = {}  # The parts of each piece for Roblox.
    for name, p in fx['pieces'].items():
        try:
            data = shapes.make(p['shape'], {**fx['palette'], **p.get('palette', {})}, p['params'])
        except ValueError as e:
            raise ValueError('pieces.%s: %s' % (name, e)) from None
        if p.get('mirror'):  # Roblox has no negative sizes, so the mirrored piece is a model of its own.
            data = (data[0] * [-1 if q in p['mirror'] else 1 for q in 'xyz'], data[1][:, ::-1] if len(p['mirror']) % 2 else data[1], *data[2:])
        built[name] = data
        parts, sliced[name] = [], []
        pieces = chunks(p, data)
        for tag, u0, u1, f, soft, layer in pieces:
            whole = [q[3] for q in pieces if q[1] == u0 and not q[4]]
            own = corners(data, f, np.concatenate(whole)) if not soft and len(whole) > 1 else (data[0], f, *data[2:])
            sliced[name].append((name + tag, own))
            f = own[1]
            box = own[0][np.unique(f)]
            low, high = box.min(0), box.max(0)
            parts.append({'name': name + tag, 'u0': round(u0, 4), 'u1': round(u1, 4), 'triangles': len(f), **({'soft': True} if soft else {}), **({'layer': layer} if layer else {}),
                          'center': [round(float(x), 5) for x in (low + high) / 2], 'size': [round(float(x), 5) for x in np.maximum(high - low, .002)]})
        report[name] = parts
        if p.get('flow') and jobs & {'glb', 'fbx'}:
            g = textures.make(p['flow']['texture'])
            small = g[::-1].reshape(g.shape[0] // 2, 2, g.shape[1] // 2, 2).mean((1, 3))  # One letter for each pixel, for Roblox.
            with open(os.path.join(out, 'flow_%s.txt' % p['flow']['texture']), 'w') as f:
                f.write(''.join('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[i] for i in np.rint(small * 63).astype(int).ravel()))
            with open(os.path.join(out, 'flow_%s.png' % p['flow']['texture']), 'wb') as f:
                f.write(textures.png(textures.make(p['flow']['texture'])))
        if max(x['triangles'] for x in parts) > 20000:
            raise ValueError(name + ': over 20000 triangles, the Roblox limit for one mesh. Lower detail')
    scene = bpy.context.scene

    def export(kind):
        obs = []
        for name, data in built.items():
            for title, own in sliced[name] if kind == 'fbx' else [(name, data)]:
                if kind == 'fbx':
                    flow = fx['pieces'][name].get('flow')
                    if flow and not title.endswith('_glow'):
                        own = finer(own, flow['tile'])
                    own = (*own[:2], neon(own[2]), *own[3:])
                ob = bpy.data.objects.new(title, mesh(title, *own))
                scene.collection.objects.link(ob)
                obs.append(ob)
        file = os.path.join(out, 'pieces.' + kind)
        if kind == 'glb':
            bpy.ops.export_scene.gltf(filepath=file, export_format='GLB', export_yup=True, export_apply=False, export_vertex_color='ACTIVE',
                                      export_materials='NONE', export_animations=False, export_normals=False)
        else:
            bpy.ops.export_scene.fbx(filepath=file, object_types={'MESH'}, apply_scale_options='FBX_SCALE_UNITS', bake_space_transform=True,
                                     axis_forward='-Z', axis_up='Y', colors_type='SRGB', mesh_smooth_type='FACE', add_leaf_bones=False, bake_anim=False)
        for ob in obs:  # The mesh goes too, or the next export renames its meshes.
            data = ob.data
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(data)
    for kind in ('glb', 'fbx'):
        if kind in jobs:
            export(kind)
    if 'shots' in jobs:
        s, cam = stage(fx)
        meshes = {}
        for name, data in built.items():
            meshes[name] = mesh(name + '_view', *data)
            p = fx['pieces'][name]
            meshes[name].materials.append(material(name, p['solid'], p['add'], p.get('flow')))
        plain, figure = material('floor', True, False), {}
        if any(q.get('fit') in ('all', 'body') for q in fx['shots']):
            fit(fx, built, fx['shots'])
        for shot in fx['shots']:
            if shot.get('fit') == 'own':
                fit(fx, built, [shot])
            s.render.resolution_x, s.render.resolution_y = shot['size']
            aspect = shot['size'][0] / shot['size'][1]
            eye, view = clock.camera(shot, math.radians(24))
            place(cam, view, True)
            cam.data.angle = math.radians(shot['lens']['fov'] if 'lens' in shot else 24)
            effects = screen.at(fx, shot['time']) if shot.get('screen') else []
            dark = np.ones(3)
            for e in effects:
                if e['kind'] == 'dim':
                    dark = dark * (1 - e['now']) * np.array(e['color'])
            s.world.node_tree.nodes['Background'].inputs[1].default_value = float(dark.mean())
            made = doll(fx, shot, figure) if 'doll' in shot and 'only' not in shot else []
            for ob in made:
                ob.color = (*dark, 1)
                s.collection.objects.link(ob)
            for a in fx['actors']:
                if 'only' in shot and a['piece'] not in shot['only']:
                    continue
                state = clock.pose(fx, a, shot['time'], eye)
                if state is None:
                    continue
                ob = bpy.data.objects.new(a['piece'], meshes[a['piece']])
                place(ob, state['matrix'])
                ob.color = (*shapes.linear(np.array(state['tint'])), state['alpha'])
                ob['wipe'], ob['erase'], ob['age'] = float(state['wipe']), float(state['erase']), float(state['age'])
                s.collection.objects.link(ob)
                made.append(ob)
            if shot['floor']:
                ground = floor(fx, shot['look'][0], 'lens' in shot)
                ground.data.materials.append(plain)
                ground['wipe'], ground['erase'] = 1., 0.
                ground.color = (*dark, 1)
                s.collection.objects.link(ground)
                made.append(ground)
            if 'label' in shot and 'lens' not in shot:
                made.append(write(shot['label'], view, eye, shot))
                s.collection.objects.link(made[-1])
            s.render.filepath = os.path.join(out, 'shot-' + shot['name'] + '.png')
            bpy.ops.render.render(write_still=True)
            if 'lens' in shot and 'label' in shot:  # Over everything, also over the bars.
                effects = effects + [{'kind': 'title', 'text': shot['label'], 'size': .035, 'pos': [.02 + .009 * len(shot['label']), .05], 'spacing': 0, 'color': [.55, .6, .7], 'now': 1.}]
            if effects:
                spot = {k: screen.project(np.array(v), eye, view, cam.data.angle, shot['size'][0] / shot['size'][1]) for k, v in shot.get('spots', {}).items()}
                screen.paint(s.render.filepath, effects, shot['time'], spot)
            for ob in made:
                bpy.data.objects.remove(ob)
    with open(os.path.join(out, 'pieces.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f)


main()
