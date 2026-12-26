---
name: rtkx-make
description: Make a map, sword, house, vehicle or any 3D thing for Roblox from a photo or a few words. Use before writing Luau or Blender code that creates parts.
---

# RTKX make

Do not ask for more detail: decide, build, show, adjust.

1. `rtkx make plan "WORDS"`: sizes, beauty, the language of the recipe and the options of its pieces. Read nothing else.
2. Photo in a file: `rtkx make photo IMAGE --tall N`. Read the coordinates from the ruled picture that it writes. Wrong cut: `--add` or `--drop`. No file: work by eye.
3. Write one short recipe, NAME.js: named groups, large masses first, loops, pieces, scatter. Leaves, textures, water and carving come by themselves. Surfaces look real unless the person or the photo wants `style:'lowpoly'` or `'blocks'`.
4. `rtkx make draw NAME.js`, then look at its picture. Gaps, overlaps and flicker are fixed alone; a line with `!` names what only you can fix. Then the largest difference: a small edit, never a rewrite. Two or three rounds.
5. With a photo: `rtkx make fit NAME.js`. The computer moves numbers and colors, at no token cost.
6. `rtkx make build NAME.js`: a Roblox script that works at once with parts, and NAME.models.gltf. Tell the person: import it once in the 3D Importer and run the script again for real leaves and fewer pieces. Weak phones: `--phone`. Only when asked: `rtkx make studio NAME.js` (open Studio), `--light` and `--terrain` (change the whole place).

- `rtkx make live --open`, in the background, shows it growing on this computer. Offer it once.
- A later change is an edit of the recipe, then draw and build again. Never move parts one by one.
- Do not open the built script or the trace file: they are long.
- Wind, moving water, trails, weapons: `rtkx script plan "WORDS"`.
- Say what still differs from the photo. A drawing is not a test in the game.
