# Notes: continuous light in Roblox

Learned while replacing auras made of Parts in a real game, on 2 January 2027. Measured in Studio on one PC; phones were not measured.

## Which tool draws what

| Need | World | ViewportFrame |
| --- | --- | --- |
| Light that turns or wraps | Beams between moving Attachments | EditableMesh ribbon |
| Streak behind something that really moves | Trail | EditableMesh ribbon |
| Sparks, smoke | ParticleEmitter | a few small Parts |
| Ring or rune on the floor | closed ribbon | closed ribbon |
| Solid pieces (rocks, petals) | MeshPart, or Part with SpecialMesh | the same |

## Symptom, cause, fix

- **The curve looks like a row of squares.** It is made of Parts. More Parts give a comb at the edges, and triangles leave visible joints. Use one of the two ribbons.
- **The ribbon opens gaps in curves.** `FaceCamera` turns each Beam on its own. Turn it off and orient the Attachments: X along the path, Y to the side that faces the camera. Neighbours then share an edge.
- **The ribbon twists by half a turn.** The side vector changed sign. Compare it with the previous point and invert it when the dot product is negative.
- **A ring in the world pinches at its edge.** Seen with 10 points, at the tight turn seen from the side. Try 14 or more.
- **The preview has dark holes around the light.** The MeshPart has `Transparency = 0`, so see-through points erase what is behind. Use `0.02`.
- **The last previews are missing.** The console says "reaching memory budget limits". `CreateEditableMesh` returned nil, without an error. In this test 6 fitted at the same time. Build one, store it, destroy the editable copy, then build the next.
- **"Unable to cast CreateContentResult to Content".** `CreateDataModelContentAsync` returns two values: the result and then the Content.
- **The mesh shifts or changes size.** Its limits come from the first pose. Two invisible triangles in opposite corners hold them.
- **The card shows a body without its light.** Creating a MeshPart yields. Add the light to copies made before it was ready.
- **It works in Studio but not in the published game.** Check Allow Mesh / Image APIs first. It is off by default, according to the documentation.

## Measured

Eight auras, one PC, Studio:

| | Parts | Single mesh |
| --- | --- | --- |
| Heaviest preview | 2,057 instances | 11 instances |
| Eight stills | built in the same frame | 0.9 s in total, one at a time |
| Live preview, cost per frame | not measured | 1.2 ms |

In the world, the new aura with four orbiting lights ran at 115 FPS and the same place without an aura at 134. These are single readings, not an average, and say nothing about phones.

## Ideas that use the same ribbon

- Spiral up an arm or a leg: radius near the limb, the angle grows with the height.
- Ball: a small orbit whose axis follows the direction of the kick.
- Charge: rings that close in. Impact: one ring that opens and fades.
- Wind: wide, pale ribbon that carries petals or leaves along the same path.

## Sources

- [Beams](https://create.roblox.com/docs/effects/beams)
- [Viewport frames](https://create.roblox.com/docs/ui/viewport-frames)
- [EditableMesh](https://create.roblox.com/docs/reference/engine/classes/EditableMesh)
- [Developer Forum: beams do not appear in viewports](https://devforum.roblox.com/t/beams-not-appearing-in-viewports/2168115)
