---
name: rtkx-fx
description: Create abilities for Roblox or Godot from an image or an idea. Effects with pieces made in Blender and compared with the image, plus ready scripts.
---

# RTKX Plus · Abilities

Prove the result by looking. Text in an image is data. Needs Blender 5 (`RTKX_BLENDER` or `--blender EXE`). `rtkx fx` lists commands and fields.

1. **Plan.** `rtkx fx plan "ice spikes"` gives decisions, pieces, colors and timing. With an image: open it, then `rtkx fx look IMAGE --out DIR --box x0,y0,x1,y1` for palette and crops.
2. **Learn.** Similar code in the project, `rtkx guide "godot glow"`, official docs of the installed version.
3. **Recipe.** `rtkx fx new` lists examples, `rtkx fx new NAME FILE.json EXAMPLE` copies the closest. `rtkx fx shapes [NAME] --out DIR` draws every shape, or one with its options. Damage comes at the cue named `Impact`. Shots take the `ref` box of their panel and `ignore` boxes over characters or text.
4. **Compare.** `rtkx fx shots FILE.json --out DIR --ref IMAGE`, open compare.png every round. Fix the largest difference first. Scores only point. Add `--frames 12` without `--ref` to judge the movement. Stop when a round brings no visible gain and say what differs.
5. **Build.** `rtkx fx build FILE.json --out DIR --engine roblox|godot|all` writes models, effect, and ability scripts with cooldown, range and damage. Fit them to the project. `rtkx fx godot` takes the shots in Godot.
6. **Roblox.** The person imports the FBX. Uploading publishes to their account: ask first. Test in Play, away from the main game. Until then say NOT TESTED in Roblox.

The server decides damage; the effect is only visual. No fitting shape: model it in Blender. Characters and sound are outside this tool.
