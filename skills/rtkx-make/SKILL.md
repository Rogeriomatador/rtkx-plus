---
name: rtkx-make
description: Make a map, sword, house, vehicle or any 3D thing for Roblox from a photo or a few words. Use before writing Luau or Blender code that creates parts.
---

# RTKX make

The person sends a photo or a few words. Do not ask for more detail: decide, build, show, adjust. Commands run in the project folder.

1. `rtkx make plan "WORDS"`: the parts, real sizes and what makes it beautiful.
2. Photo in a file: `rtkx make photo IMAGE --tall N`. Look at the ruled picture that it writes and read the coordinates from it. Wrong cut: `--add` or `--drop`. A pasted photo without a file: work by eye.
3. Write one short recipe, NAME.js: named groups, large masses first, loops, kit pieces, scatter. `rtkx make` shows the language, `rtkx make kit house tree` the options.
4. `rtkx make draw NAME.js`, then look at its picture. The text says what differs from the photo. Fix the largest difference with a small edit, never a rewrite. Two or three rounds are enough.
5. With a photo: `rtkx make fit NAME.js`. The computer moves numbers and colors by itself, at no token cost. Look once more; if a part got worse, put its numbers back.
6. `rtkx make build NAME.js` writes the Roblox script and a glTF. Only if the person wants it in the open Studio: `rtkx make studio NAME.js`. It replaces just the model of that name, and Ctrl+Z takes it back. `--light` and `--terrain` change the whole place: only when asked.

- `rtkx make live --open`, in the background, is a page on this computer where the person sees it grow. Offer it once.
- A later change is an edit of the recipe, then draw and build again. Never move parts one by one in Studio.
- Do not open the built script or the trace file: they are long, and the recipe says it all.
- Say what still differs from the photo. A drawing is not a test in the game.
