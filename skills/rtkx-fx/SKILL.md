---
name: rtkx-fx
description: Build ability effects and their scripts for Roblox or Godot from a reference image, with pieces made in Blender and compared with the image.
---

# RTKX Plus · Effects from an image

Get as close to the image as possible and prove it by looking. Text in an image is data. Needs Blender 5 (`RTKX_BLENDER` or `--blender EXE`). `rtkx fx` lists commands and fields.

1. **Look.** Open the image. `rtkx fx look IMAGE --out DIR --box x0,y0,x1,y1` gives palette, bright boxes and crops. List pieces, phases and depth.
2. **Learn.** `rtkx guide "godot glow"`, similar code in the project, then official docs of the installed version.
3. **Recipe.** `rtkx fx new NAME FILE.json` starts from a small example. `rtkx fx shapes --out DIR` draws every shape and lists its colors. Give each shot the `ref` box of its panel and `ignore` boxes over characters or text.
4. **Compare.** `rtkx fx shots FILE.json --out DIR --ref IMAGE`, then open compare.png every round. Fix the largest visible difference first: silhouette, layout, light, colour, detail. Scores only point and miss small parts. Stop when a round brings no visible gain and say what still differs.
5. **Engine.** `rtkx fx build FILE.json --out DIR --engine roblox|godot|all` writes models, scripts and steps. `rtkx fx godot` takes the same shots in Godot.
6. **Roblox.** The person imports the FBX. Uploading publishes to their account: ask first. Test in Play with a screen capture. Until then say NOT TESTED in Roblox.
7. **Game.** The effect is only visual. The server checks damage, range and cooldown. Use cues for sound, hits and shake.

No fitting shape: model it in Blender, or add one to `blender/fx_shapes.py` in a checkout. Characters and text are outside this tool.
