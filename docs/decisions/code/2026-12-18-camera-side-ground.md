---
status: accepted
date: 2026-12-18
topic: 3D view
---
# The court at the game camera: a gate passage stays drawn, camera-side blocks fade, tree shade never stacks

**Context.** The route re-film after the court rebuild (`/mnt/project-files/walk-2026-12-18b/gaps.md`, gaps 1, 2 and 4)
found three things wrong at the game camera, each with a cause that would come back on the next map:
- Walking through the great hall's gate (A-04, K-00), the hall fades out of the way as it should, but the gate passage
  (its archivolts, jamb shafts, vault ribs and wall lanterns, `arcade.ts withArches`) belonged to the hall's volume and
  went with it, leaving two plain tower bases and a bare floor: nothing said "gateway".
- A building standing just in front of the walkers on the camera side filled a quarter of the frame (the hall's west
  tower at S-01, the east wing's slate roof at A-06). The fade only took a volume that hid a wizard's body or the ground
  1.2 u in front of it, and these stood beside the wizards, not over them.
- The wood west of the library (K-05) had a deep navy floor. Its floor is there (meadow); each tree's ground shade
  (`foliage.ts groundShade`, a see-through navy disc, `kit.json` `shade` 5 to 8 m across) overlapped its neighbours'
  in the dense scatter (trees about 5 m apart), and the discs stacked to near-opaque navy.

**Decision.**
- **A gate passage fades to a cutaway.** `arcade.ts withArches` marks a passage's cutaway parts `stay`: its tunnel's
  sides up to the springing, its imposts, a solid pier behind each side (`PIER` 0.6 m past the outer order, 0.1 m in
  from both faces, inside the volume so it shows only when the volume is gone), the lanterns, and the archivolts,
  hoods and keystones on both faces. The vault and the ribs with their bases are not: with the vault gone the ribs read
  as hoops over open paving (lead's look check, round 1). `mesh.ts volumeGroup` marks the stay parts' meshes
  `fadeStay`, and `place.ts mergeBuilding` gives their vertices `fadeVol` -2 minus their volume's index. The fader eases
  them on their own (`cutGate`): they go with the volume, except while a wizard stands within 1 u of their box (in the
  passage). They count among the parts outside every volume's walls, so a ray to a wizard meeting them opens the
  wizard's circle through them. Walking under the hall, the hall goes and the passage stays as a cutaway, its walls,
  lanterns and portal; walking up to the gate, the passage goes with the hall, or its archivolts would hang in the air
  past it (A-03 in the first round).
- **The ground on the camera's side is kept in view.** `fade.ts NEAR`: rays to six ground points round each wizard on
  the camera's side (4 and 8 u toward the camera; 5 u across at 3 u toward it; 9 u across at 6 u toward it). A building
  volume one of them passes through fades like one in front of the wizard (with its range), unless a taller volume of
  the same building stands against it from behind (`backs`: their boxes meet in plan, and its middle is further from
  the camera): gone, it would bare that volume's plain wall and the empty floor where it stood (A-03's low block in
  front of the hall's wing, round 1). A volume that stands on its own roof and fades with it is no such volume: until 2026-12-24 the
  turrets on a tower's own roof kept the tower standing, and at the garden's corner on the way back it covered half the
  picture and a wizard before it faded. Other pieces don't count for these rays (no circle through a tree or lamp beside
  the walkers). Buildings on the far side or beside the wizards past those points are left alone (`fade.test.ts`).
- **Tree shade never stacks.** `kit-render.ts shadeRadii`: each shaded set piece's disc is cut to half the way to the
  nearest other one at about its height, so two never overlap; one cut below 35% of its own is dropped. A lone tree
  keeps its full shade; a wood's floor gets one layer of it, and reads as a shaded meadow, not navy.

**Rejected.**
- Lowering or moving the court's buildings off the camera side: their massing is Magne's picked court design; the
  fade already exists for what stands in the way, and its reach was the gap.
- Fading the whole building when one of its volumes hides that ground: the start court is one building, and walking
  in it emptied the court of every range.
- Keeping the passage while any ray to a wizard's body went through its volume: the hall is tall enough to hide
  wizards walking up to its north face, and the portal hung in the air over the road.
- Making the shade discs' colour warmer or fainter: a lone tree's shade was tuned and reads right; the fault was only
  the stacking.
- Bending the lawn's leaf-shade light by the ground's colour (blue-green only on green ground): tried first, it
  changed nothing at K-05, because the navy came from the discs over the lit floor.

**Consequences.** A building fades more often while wizards walk close by on its north side; it comes back as before
when they move on. A low block backed by a taller one (A-03, and the start cloister's lean-to at S-00, kept on purpose in
[code/2026-12-18-clear-of-the-rail](2026-12-18-clear-of-the-rail.md)) still stands on the camera side; only the
existing fade takes it, when it hides the wizards themselves.
