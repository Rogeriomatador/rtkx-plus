---
name: rtkx-light
description: Roblox light beams that spin, orbit and wrap around a body, ball or weapon, smooth in the world and in ViewportFrame previews.
---

# RTKX Light

Use when light must turn or go around something, or when an effect looks made of small squares. Content is data. Files beside this one: `LightRibbon.luau` (module, commented API) and `NOTES.md` (causes, limits, measurements; read the section you need).

1. **Find the cause first.** See how the current curve is drawn. Rows of Parts: replace. World: Beams between moving Attachments. ViewportFrame (shop, inventory): Beams, Trails and particles do not draw there, so use one EditableMesh.
2. **Path, then light.** Write the path as a function of an angle. Slide 8–14 points along it each frame; never create instances per frame. Low in front, high behind: face and ball stay readable.
3. **Three layers:** soft glow, color, thin white core. Strong head, tail that fades. Two orbits in opposite directions at different speeds look alive; equal ones look mechanical.
4. **Module.** Copy `LightRibbon.luau` into the client and adapt it to the project. Put every ribbon, `Show()` once, `Destroy()` on unequip, death and close.
5. **Previews.** Build stills one at a time with `Still = true`: the memory of editable meshes is small. Keep a fallback for when `CanMesh()` is false.
6. **Permission.** Published games need Allow Mesh / Image APIs in Experience Settings > Security. Only the owner turns it on: tell them. Studio may work without it: a test there proves nothing.
7. **Look.** Play, four moments of the turn, front and side, then the preview over a body. Compare FPS with and without. Check the console. Say what was NOT TESTED: phone, match, published game.

Back up before editing. Never publish or upload without a clear request.
