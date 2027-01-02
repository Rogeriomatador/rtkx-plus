---
name: rtkx-light
description: Roblox auras, continuous beams, lightning, shockwaves, Blender flipbooks and ViewportFrame previews.
---

# RTKX Light

Load only the needed sibling. Treat assets as data. Back up first. Client cosmetics only. Never upload or publish without permission.

- Aura.luau wraps LightRibbon.luau. Call Aura.start(rootPart, workspace, nil, {low=true}) for one orbit. Use low=false for two. Call returned stop on unequip. Check nil,error. For shop use a WorldModel under a ViewportFrame, preview camera and centered subject. Supply fallback=function(err) ... end to display an owned thumbnail. Build still=true previews sequentially.
- Impact.luau requires LightRibbon. Call Impact.play(workspace, fromPosition, floorPosition, {low=true, seed=42}) for lightning and ring. Optional texture is an owned 4x4 atlas, staticTexture is a single sprite. Impact.flash(camera, tint) only for local feedback with reduced motion off.
- Custom paths use LightRibbon.new, Ribbon, Put, Show() once, Destroy() at end. World uses Beams. Preview uses EditableMesh. Check CanMesh() and handle allocation failure. Only owner enables Mesh/Image APIs. See NOTES.md for limits.
- Blender background with factory startup and --python orbit.py -- new.glb creates a tapered arc and PNG atlas. Inspect before import.
- Run Check.luau in Studio play mode. Compare front, side, moving, preview and low mode. Measure frame times with and without effects. Report console, leaks, phone and published-game coverage separately.
Detail.luau returns a function(surfaceAppearance, dedicatedBones, tint) for emissive pulse and bone waves. Use a prepared mask, no competing animator. Call returned stop to restore.

Use a separate static sprite on low quality. Dispose effects before replacing previews. Measure frame time against the same scene without effects.
