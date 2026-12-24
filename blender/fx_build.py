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
import fx_time as clock  # noqa: E402

AXES = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # Recipe (x, y, z) -> Blender (x, -z, y).


def mesh(name, v, f, c, u):
    me = bpy.data.meshes.new(name)
    used, f = np.unique(f, return_inverse=True)
    f = f.reshape(-1, 3)
    v, c, u = v[used], c[used], u[used]
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', (v @ AXES.T).astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    uv = np.stack([u, np.full(len(u), .5)], 1)[f.ravel()]
    me.uv_layers.new(name='UVMap').uv.foreach_set('vector', uv.astype(np.float32).ravel())
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([shapes.linear(c[:, :3]), c[:, 3:]], 1).astype(np.float32).ravel())
    me.color_attributes.active_color = layer
    return me


def chunks(piece, data):
    """A piece that is drawn on along U becomes several parts where the engine has no shader."""
    v, f, c, u = data
    n = piece.get('cuts', 1)
    if n == 1:
        return [('', 0., 1., f)]
    mid = u[f].mean(1)
    k = np.minimum((mid * n).astype(int), n - 1)
    return [('_%d' % (i + 1), i / n, (i + 1) / n, f[k == i]) for i in range(n) if (k == i).any()]


def material(name, solid, add):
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
    glow, clear = new('ShaderNodeEmission'), new('ShaderNodeBsdfTransparent')
    link(tint.outputs[2], glow.inputs['Color'])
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
        for a in fx['actors']:
            if 'only' in shot and a['piece'] not in shot['only'] or fx['pieces'][a['piece']]['add'] and len(fx['pieces']) > 1 and 'only' not in shot:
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


def floor(fx, x):
    m = shapes.Mesh()
    base = shapes.paint(fx['palette'], 'floor')
    line = np.append(np.clip(base[:3] * 1.45, 0, 1), 1)
    m.add([[x - 9, -.012, 6], [x + 9, -.012, 6], [x + 9, -.012, -1.6], [x - 9, -.012, -1.6]], [[0, 1, 2], [0, 2, 3]], base)
    for i in range(-14, 15):
        m.add([[x + i * .65 - .004, -.01, 6], [x + i * .65 + .004, -.01, 6], [x + i * .65 + .004, -.01, -1.6], [x + i * .65 - .004, -.01, -1.6]], [[0, 1, 2], [0, 2, 3]], line)
    for i in range(-9, 3):
        z = -i * .65
        m.add([[x - 9, -.01, z], [x + 9, -.01, z], [x + 9, -.01, z - .009], [x - 9, -.01, z - .009]], [[0, 1, 2], [0, 2, 3]], line)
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
    for name, p in fx['pieces'].items():
        try:
            data = shapes.make(p['shape'], {**fx['palette'], **p.get('palette', {})}, p['params'])
        except ValueError as e:
            raise ValueError('pieces.%s: %s' % (name, e)) from None
        if p.get('mirror'):  # Roblox has no negative sizes, so the mirrored piece is a model of its own.
            data = (data[0] * [-1 if q in p['mirror'] else 1 for q in 'xyz'], data[1][:, ::-1] if len(p['mirror']) % 2 else data[1], *data[2:])
        built[name] = data
        parts = []
        for tag, u0, u1, f in chunks(p, data):
            box = data[0][np.unique(f)]
            low, high = box.min(0), box.max(0)
            parts.append({'name': name + tag, 'u0': round(u0, 4), 'u1': round(u1, 4), 'triangles': len(f),
                          'center': [round(float(x), 5) for x in (low + high) / 2], 'size': [round(float(x), 5) for x in np.maximum(high - low, .002)]})
        report[name] = parts
        if max(x['triangles'] for x in parts) > 20000:
            raise ValueError(name + ': over 20000 triangles, the Roblox limit for one mesh. Lower detail')
    scene = bpy.context.scene

    def export(kind):
        obs = []
        for name, data in built.items():
            v, f, c, u = data
            for (tag, _, _, part), info in zip(chunks(fx['pieces'][name], data) if kind == 'fbx' else [('', 0, 1, f)], report[name]):
                title = name + tag
                ob = bpy.data.objects.new(title, mesh(title, v, part, c, u))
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
            meshes[name].materials.append(material(name, p['solid'], p['add']))
        plain = material('floor', True, False)
        if any(q.get('fit') == 'all' for q in fx['shots']):
            fit(fx, built, fx['shots'])
        for shot in fx['shots']:
            if shot.get('fit') == 'own':
                fit(fx, built, [shot])
            s.render.resolution_x, s.render.resolution_y = shot['size']
            aspect = shot['size'][0] / shot['size'][1]
            eye, view = clock.camera(shot, math.radians(24))
            place(cam, view, True)
            made = []
            for a in fx['actors']:
                if 'only' in shot and a['piece'] not in shot['only']:
                    continue
                state = clock.pose(fx, a, shot['time'], eye)
                if state is None:
                    continue
                ob = bpy.data.objects.new(a['piece'], meshes[a['piece']])
                place(ob, state['matrix'])
                ob.color = (*shapes.linear(np.array(state['tint'])), state['alpha'])
                ob['wipe'], ob['erase'] = float(state['wipe']), float(state['erase'])
                s.collection.objects.link(ob)
                made.append(ob)
            if shot['floor']:
                ground = floor(fx, shot['look'][0])
                ground.data.materials.append(plain)
                ground['wipe'], ground['erase'] = 1., 0.
                s.collection.objects.link(ground)
                made.append(ground)
            if 'label' in shot:
                made.append(write(shot['label'], view, eye, shot))
                s.collection.objects.link(made[-1])
            s.render.filepath = os.path.join(out, 'shot-' + shot['name'] + '.png')
            bpy.ops.render.render(write_still=True)
            for ob in made:
                bpy.data.objects.remove(ob)
    with open(os.path.join(out, 'pieces.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f)


main()
