---
name: rtkx-blender
description: Build original 3D assets, aura meshes, accessories, rigs and maps using Blender with tested engine exports.
---

# RTKX Blender

Load on demand for 3D work. Detect the installed Blender executable and version; use headless Python and a separate working file rather than editing an open project. Preserve source .blend and reference provenance.

1. Convert the request into silhouette, proportion, scale, materials, motion and engine target. For a reference, distinguish observed geometry from inferred hidden surfaces. Use front/side/top views and a human or rig scale marker.
2. Block out in collections, check shapes from multiple views, then add details. Prefer reusable mesh components, bevels, curves, layered meshes, UVs and baked textures over thousands of instances. For auras separate emissive core, outline, glow and sparse moving accents; test on light and dark backgrounds.
3. Inspect actual renders from at least two views, wireframe and bounding dimensions when relevant. For animation inspect contact, clipping, anticipation and recovery. In maps test walkable surfaces, collisions, doors, spawn clearance and navigation.
4. Apply transforms and verify pivot, normals, UVs, scale, naming and triangle/material count. Use FBX for Roblox and GLB/glTF for Godot. Blender-only shaders, procedural nodes and lights are not guaranteed to transfer; bake textures or reproduce with engine materials. Preserve editable source.
5. Export to staging; reimport or validate output. Roblox R6/R15 attachments, accessories and meshes need engine-specific tests. For FX use rtkx fx; for maps use rtkx make. No automatic upload or publishing. Report actual render/export versus engine tests not performed.
6. Efficiency: read only necessary scripts, cache unchanged inputs, use low-res iterations before final render, report artifact paths not base64 or full logs.

Verify scale, pivot, normals and texture paths after reimport. For light arcs and a 4x4 particle atlas use rtkx-light/orbit.py in a clean background process.
