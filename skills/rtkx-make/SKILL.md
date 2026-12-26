---
name: rtkx-make
description: Make a map, sword, house, vehicle or any 3D thing for Roblox from a photo or a few words. Use before writing Luau or Blender code that creates parts.
---

# RTKX make

The person sends a photo or a few words. Do not ask for more detail: decide, build, show, adjust. Commands run in the project folder.

1. `rtkx make plan "WORDS"`: sizes, what makes it beautiful, the language of the recipe and the options of the pieces it needs. It is all you need to read.
2. Photo in a file: `rtkx make photo IMAGE --tall N`. Look at the ruled picture that it writes and read the coordinates from it. Wrong cut: `--add` or `--drop`. A pasted photo without a file: work by eye.
3. Write one short recipe, NAME.js: named groups, large masses first, loops, pieces, scatter. Textures, leaves, water, reflections and carving come by themselves: name the material and the piece, never model them by hand.
4. `rtkx make draw NAME.js`, then look at its picture. Fix the largest difference with a small edit, never a rewrite. Two or three rounds are enough.
5. With a photo: `rtkx make fit NAME.js`. The computer moves numbers and colors, at no token cost. Look once more.
6. `rtkx make build NAME.js`: a Roblox script that works at once with parts, and NAME.models.gltf. Tell the person: imported once in the 3D Importer, it gives real leaves and carving with far fewer pieces when the script runs again. Weak phones: `--phone`. In the open Studio, only if the person wants it: `rtkx make studio NAME.js`. It replaces just the model of that name. `--light` and `--terrain` change the whole place: only when asked.

- `rtkx make live --open`, in the background, shows it growing on this computer. Offer it once.
- A later change is an edit of the recipe, then draw and build again. Never move parts one by one in Studio.
- Do not open the built script or the trace file: they are long.
- Say what still differs from the photo. A drawing is not a test in the game.
