"""Read-only compact report. Run inside Blender with --python or from Text Editor."""
import json
import sys
from collections import Counter


def scene_report(scene, selected=None, limit=30):
    objects = list(scene.objects)
    selected_ids = set(selected or ())
    counts = Counter(obj.type for obj in objects)
    ordered = sorted(objects, key=lambda obj: (obj.name not in selected_ids, obj.name.casefold()))
    items = []
    for obj in ordered[:limit]:
        item = {"name": obj.name, "type": obj.type}
        if obj.type == "MESH" and obj.data is not None:
            item["mesh"] = {"vertices": len(obj.data.vertices), "faces": len(obj.data.polygons)}
        if obj.parent is not None:
            item["parent"] = obj.parent.name
        if obj.modifiers:
            item["modifiers"] = [mod.type for mod in obj.modifiers]
        materials = [slot.material.name for slot in obj.material_slots if slot.material is not None]
        if materials:
            item["materials"] = materials
        items.append(item)
    return {
        "scene": scene.name,
        "frame": scene.frame_current,
        "units": {"system": scene.unit_settings.system, "scale_length": scene.unit_settings.scale_length},
        "objects_total": len(objects),
        "types": dict(sorted(counts.items())),
        "objects_shown": items,
        "objects_omitted": max(0, len(objects) - len(items)),
        "mesh_counts": "base mesh; modifiers and instances not evaluated",
    }


def main():
    import bpy
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if args and (len(args) != 2 or args[0] != '--limit' or not args[1].isdigit() or not 1 <= int(args[1]) <= 10000):
        raise SystemExit('Use -- --limit N (1..10000)')
    limit = int(args[1]) if args else 30
    selected = [obj.name for obj in bpy.context.selected_objects]
    result = scene_report(bpy.context.scene, selected, limit)
    print('RTKX_BLENDER_REPORT ' + json.dumps(result, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
