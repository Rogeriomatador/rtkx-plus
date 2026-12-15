"""Benchmark fixture for a separate factory-startup Blender process only."""
import bpy

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Use --background --factory-startup without a file")
scene = bpy.context.scene
base = scene.objects["Cube"]
for i in range(120):
    obj = base.copy()
    obj.name = f"Box_{i:03}"
    obj.location = ((i % 12) * 3, (i // 12) * 3, 0)
    scene.collection.objects.link(obj)
    if i == 87:
        obj.modifiers.new("Smooth", "SUBSURF").levels = 2
        obj.data = base.data.copy()
        obj.data.materials.clear()
        obj.data.materials.append(bpy.data.materials.new("Coral"))
bpy.context.view_layer.update()
