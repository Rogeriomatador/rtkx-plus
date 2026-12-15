"""Read-only compact report. Run inside Blender with --python or from Text Editor."""
import argparse
import json
import sys
from collections import Counter


def geometry(mesh):
    # Blender polygons have n-2 triangles. Use the tessellation cache when available.
    stats = {"vertices": len(mesh.vertices), "faces": len(mesh.polygons)}
    if hasattr(mesh, "loop_triangles"):
        stats["triangles"] = len(mesh.loop_triangles)
    return stats


def scene_report(scene, selected=None, limit=30, depsgraph=None):
    objects = list(scene.objects)
    selected_ids = set(selected or ())
    counts = Counter(obj.type for obj in objects)
    ordered = sorted(objects, key=lambda obj: (obj.name not in selected_ids, obj.name.casefold()))
    items = []
    for obj in ordered[:limit]:
        item = {"name": obj.name, "type": obj.type}
        if hasattr(obj, "dimensions"):
            item["dimensions"] = [round(v, 6) for v in obj.dimensions]
            item["collections"] = [c.name for c in obj.users_collection]
        if obj.type == "MESH" and obj.data is not None:
            item["mesh"] = geometry(obj.data)
            item["uv_layers"] = len(getattr(obj.data, "uv_layers", ()))
            if depsgraph is not None:
                evaluated = obj.evaluated_get(depsgraph)
                if evaluated.is_evaluated and evaluated.type == 'MESH':
                    item["evaluated"] = geometry(evaluated.data)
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
        "mesh_counts": "mesh=base; evaluated=active view layer if available; instances not expanded",
    }


def main():
    import bpy
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=30)
    parser.add_argument('--evaluated', action='store_true')
    parser.add_argument('--output')
    opts = parser.parse_args(args)
    if not 1 <= opts.limit <= 10000:
        raise ValueError('Expected --limit 1..10000')
    selected = [obj.name for obj in getattr(bpy.context, 'selected_objects', ())]
    graph = bpy.context.evaluated_depsgraph_get() if opts.evaluated else None
    result = scene_report(bpy.context.scene, selected, opts.limit, graph)
    report = json.dumps(result, ensure_ascii=False, separators=(',', ':'))
    if opts.output:
        with open(opts.output, 'x', encoding='utf-8') as out:
            out.write(report)
    else:
        print('RTKX_BLENDER_REPORT ' + report)


if __name__ == '__main__':
    main()
