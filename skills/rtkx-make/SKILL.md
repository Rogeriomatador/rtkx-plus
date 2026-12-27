---
name: rtkx-make
description: Make a map, sword, house, vehicle or any 3D thing for Roblox from a photo or a few words. Use before writing Luau or Blender code that creates parts.
---

# RTKX make

Ask nothing: decide, build, show, adjust.

1. `rtkx make plan "WORDS"`: sizes, beauty, the language of the recipe and the options of its pieces. Read no more.
2. Photo in a file: `rtkx make photo IMAGE --tall N`. Read coordinates from its ruled picture. Wrong cut: `--add` or `--drop`. No file: work by eye. Buildings: `rtkx make kit grid`.
3. Write one short recipe, NAME.js: named groups, large masses first, loops, pieces, scatter. Leaves, textures and water come by themselves. Surfaces look real unless the person or the photo wants `style:'lowpoly'` or `'blocks'`.
4. `rtkx make draw NAME.js`, then look at its picture. A line with `!` names what only you can fix. Then the largest difference: a small edit, no rewrite. Two rounds or three.
5. With a photo: `rtkx make fit NAME.js`. It moves numbers and colors, at no token cost. A detail still off: `rtkx make kit detail`.
6. `rtkx make build NAME.js`: a Roblox script that works at once with parts, and NAME.models.gltf. Tell the person: import it once in the 3D Importer, run the script again. Weak phones: `--phone`. Only when asked: `rtkx make studio NAME.js`, and `--light`, `--terrain` (change the whole place).

- A still image or Blender, not a map: `rtkx make kit bake`.
- `rtkx make live --open`, in the background, shows it growing. Offer it once.
- A later change edits the recipe, then draw and build. Never move parts one by one.
- Never open built scripts, traces or .json.
- Wind, trails, weapons: `rtkx script plan "WORDS"`.
- Photo and Studio: `rtkx make compare NAME.js`.
