---
name: rtkx-make
description: Make a map, sword, house, vehicle or any 3D thing for Roblox from a photo or a few words. Use before writing Luau or Blender code that creates parts.
---

# RTKX make

Decide, build, show, adjust. Stay local if Studio is excluded.

1. Run `rtkx make plan "WORDS"` for recipe options.
2. Object: `rtkx make photo IMAGE --tall N`. Read the ruled picture. Correct with --add or --drop. Scene: `rtkx make grid IMAGE --vanish x,y`. See GUIDE.md for camera, grid and detail tools.
3. Write NAME.js with named groups. Start with large masses, then trim. Use loops, pieces and scatter. Use solid floors to avoid Terrain.
4. Inspect `rtkx make draw NAME.js` and warnings. For scenes compare grid and zoom, trust only reliable offsets. Use knobs and refine in a fresh output folder. Review the refined copy. Use fit for traced objects.
5. For projected textures use `rtkx make bake NAME.js --viewer`. Show the baked and geometry views. Explain single-view limits and that the viewer embeds image data.
6. `rtkx make build NAME.js` writes Roblox scripts and models. Import NAME.models.gltf once in 3D Importer then run the scripts. Use --phone for lighter output. Only on request use make studio, --light or --terrain.

Offer make live --open once. Do not read generated scripts or traces. Use rtkx script plan for effects. Only with Studio authorized use make compare without --shot.
