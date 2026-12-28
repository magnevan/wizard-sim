---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The shade at a thing's foot follows the ground it stands on

**Context.** On freshly made lands the worst marks on the ground were hard-edged shapes round things. There were two kinds.

- **Posts.** Under every signpost and lantern lay a dark patch with a square edge. The contact shade reads the scene's heights from above (`world/lamp-bake.ts`), and counts ground more than 0.6 u below that height as fully shaded, so a post's boards and roof printed their outline on the ground.
- **Big rocks.** Torn dark flaps lay beside the mountain pass's crags. The soft film round a thing's foot (`world/kit-contact.ts`) sat a hair above the ground's true height, but the floor's mesh may miss that height by up to 0.18 u (`SLACK` in `world/relief.ts`), so the two cut through each other. The film was also laid round the whole rock, its buried part too, which on a tilted slab reaches much farther than what shows. And a crag was moved whole to the ground's height at its middle, so on a road's bank one end hung in the air.

**Decision.**

- Ten posts, poles and lines, and seven carts whose shafts did the same, are marked `raised` in `tools/kit/kit.json`, as wagons were: they are left out of the contact shade. Their cast shadow is what shade they keep (the opening's lantern has its film too).
- The film is held as far off a bent ground as the floor may miss it (`clearOf` in `world/relief-map.ts`), and stays down where the ground is level. Near where people walk the floor is cut finer, so the lift is smaller there (0.12 u against 0.18): lifted by the full amount, a lamp's light covered the feet of what stood in it.
- A thing sunk deeper than 0.3 m is outlined where it comes out of the ground (`BURIED`), and its film fades on both sides of the outline, since that runs straight past the gaps between loose blocks. This reaches the opening's eight outcrops and a few other rocks made in code; its stills show no difference.
- The rocks made in code (`ROCK` in `world/relief.ts`: crags, outcrops, lawn stones) are bent along the ground a corner at a time.

**The same for what spells lay on the ground.** The light under every spray (`fan` in `view3d/fx/fire.ts`) was one flat sheet at the caster's height, so on a bank it ended in a torn straight line. It now follows the ground, and every ground sheet (`GroundDecal`, and `GroundStrip` under a beam) is held clear of it by the same `clearOf`. Where there is no floor it stays at the caster's height. Pools of light that stay in one place (the dark town's lamps, a campfire) are laid the same way once, by `view3d/ground-sheet.ts`; a lamp's pool then grows by its picture and not by its size, so the sheet stays put. The old wood's sun patches (`view3d/wood-light.ts`) are laid like that too, all of a neighbourhood in one mesh, each square and picked out by the shader, since the sun they lie along turns with the hour.

**Snow round things** (`landDrifts` in `world/land-look.ts`). Snow was kept out from under everything, so a bench or a fire ring got a white ring with bare ground in it. Only what is wide and tall enough to walk under (`SHELTER`) keeps a dry floor now, with snow on its lee side alone.

**Eaves and awnings** printed their outline on open ground the way the posts did, and can't be left out of the shade. On a generated land that shade comes in over the height overhead (0.5 to 1.6 u) in place of a step at 0.6 u, and is the mean of four looks round the point, half a unit out, since the map is coarse on a wide land; elsewhere the step and the one look stay. It holds for everything overhead, crates and benches too, and the shade at every foot there is about half a unit wider and softer.

**Rejected.** A softer threshold in the contact shade for everything: it would change the dark line at every wall's foot in the opening. Finding thin-footed pieces by their geometry: it caught crags as well, and its answer depended on how the first piece of a kind was turned. Cutting the film up finer: its triangles are already small, so it added almost none and wasn't what was wrong.

**Cost.** A new post with a wide top needs `raised` by hand, or it prints a patch. The film's triangles stay about the same (733,192 against 732,076 on one pass).
