# Aura Forge — RTKX Plus
Original cosmetic FX recipes with Blender renders. The screenshots are actual generated geometry (without a character); runtime testing in Roblox/Godot is separate.

| Solar | Tempest | Void |
| --- | --- | --- |
| ![Solar](solar-main.png) | ![Tempest](tempest-main.png) | ![Void](void-main.png) |
| [Side](solar-side.png) · [Recipe](../../fx/examples/solar-aura.json) | [Side](tempest-side.png) · [Recipe](../../fx/examples/tempest-aura.json) | [Side](void-side.png) · [Recipe](../../fx/examples/void-aura.json) |
| 3522 mesh triangles | 2494 mesh triangles | 2776 mesh triangles |

Each preset has 30 actors in standard and 16 in mobile. Mesh triangle counts describe unique generated meshes, not total runtime triangles or device FPS.

## Use
- `rtkx fx aura MyAura aura.json void mobile`
- `rtkx fx check aura.json`
- `rtkx fx shots aura.json --out preview --blender PATH_TO_BLENDER`
- `rtkx fx build aura.json --out export --engine all --blender PATH_TO_BLENDER`

Customize palette, energy shapes and timing rather than shipping the preset unchanged. Output: editable JSON, FBX/GLB, player scripts and cosmetic integration instructions. No damage scripts for kind aura. Roblox adapter follows the root, stops on death/removal and can repeat with a fade at each cycle. Godot uses the FxPlayer API; integration and engine runtime performance still need testing. No assets were published to a game.

## Light that turns around the body
![The same module in the world, in a live preview and in a still](light-ribbon.jpg)

Left: in the world. Middle: live inside a ViewportFrame. Right: a still inside a ViewportFrame. Install with `rtkx skill --light`. [Skill](../../skills/rtkx-light/SKILL.md) · [Module](../../skills/rtkx-light/LightRibbon.luau) · [Notes](../../skills/rtkx-light/NOTES.md)

Skills: [FX](../../skills/rtkx-fx/SKILL.md), [Blender](../../skills/rtkx-blender/SKILL.md), [Map/3D](../../skills/rtkx-make/SKILL.md), [Roblox QA](../../skills/rtkx-roblox/SKILL.md).
