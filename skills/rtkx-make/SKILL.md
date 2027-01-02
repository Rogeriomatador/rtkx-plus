---
name: rtkx-make
description: Make Roblox maps and 3D objects from photos or descriptions; use before procedural geometry or Blender code.
---

# RTKX make

Stage changes; ask only about blocked decisions or live edits.

1. `rtkx make plan "WORDS"`: dimensions, style, recipe options. Read only needed options.
2. `rtkx make photo IMAGE --tall N`: ruled reference, coordinates, correct cuts with --add/--drop. Buildings: `rtkx make kit grid`. Distinguish observed and inferred surfaces.
3. Short NAME.js recipe: named groups, masses first, loops, reusable pieces, scatter; choose realistic, lowpoly or blocks.
4. `rtkx make draw NAME.js`: inspect render, fix largest difference, repeat. With photo: `rtkx make fit NAME.js` adjusts values; kit detail for missing detail.
5. `rtkx make build NAME.js`: script and models.gltf; import once, rerun script. Weak phones: --phone. Use kit bake for textured standalone meshes. Check scale, collisions, navigation and actual import.
6. Compare photo and Studio: `rtkx make compare NAME.js`. Record reference, recipe, previews, export and test evidence. See docs/mapas.
7. For later changes edit recipe, not individual parts. Read targeted output only. `rtkx make live --open`, in the background, optional; studio, --light and --terrain only on request.

Wind/trails: rtkx-fx or rtkx script plan. Blender assets: rtkx-blender.

Match camera and scale from two landmarks before detailing. Check walkable paths, occluded areas and collisions from a second angle. Mark inferred geometry.
