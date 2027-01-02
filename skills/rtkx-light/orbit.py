"""Blender --background --factory-startup --python orbit.py -- output.glb"""
import math
import sys
from pathlib import Path
import bpy

out = Path(sys.argv[sys.argv.index("--")+1]).resolve()
if out.suffix.lower() != ".glb" or out.exists() or out.with_suffix(".png").exists():
    raise ValueError("Choose new GLB and PNG names")
bpy.ops.object.select_all(action="DESELECT")
curve = bpy.data.curves.new("Aurora", "CURVE")
curve.dimensions = "3D"
curve.bevel_depth = .065
curve.bevel_resolution = 3
spline = curve.splines.new("POLY")
spline.points.add(95)
for j, point in enumerate(spline.points):
    u = j/95
    a = 5.6*u
    point.co = (2*math.cos(a), 2*math.sin(a), 1.5*math.sin(a)+.12*math.sin(4*a), 1)
    point.radius = max(.01, math.sin(math.pi*u)**.65)
obj = bpy.data.objects.new("Aurora", curve)
bpy.context.collection.objects.link(obj)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.convert(target="MESH")
bpy.ops.export_scene.gltf(filepath=str(out), use_selection=True, export_format="GLB")
# Sixteen procedural burst frames, first frame at top left.
image = bpy.data.images.new("Pulse", width=512, height=512, alpha=True)
pixels = []
for y in range(512):
    for x in range(512):
        u = ((3-y//128)*4+x//128)/16
        a, b = (x%128-63.5)/64, (y%128-63.5)/64
        r = math.hypot(a,b)
        edge = .08+.71*u+.035*math.sin(math.atan2(b,a)*7+u*6)
        opacity = math.exp(-((r-edge)/.058)**2)*(1-u)**.75
        pixels.extend((1,1,1,opacity))
image.pixels.foreach_set(pixels)
image.filepath_raw = str(out.with_suffix(".png"))
image.file_format = "PNG"
image.save()