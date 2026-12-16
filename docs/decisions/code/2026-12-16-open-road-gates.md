---
status: accepted
date: 2026-12-16
topic: Content pipeline
---
# A road gate is two lodges beside the road and iron leaves standing open, drawn as a fence run

**Context.** The splayed-screen gatehouses ([2026-12-16-gatehouse-splayed-screens](2026-12-16-gatehouse-splayed-screens.md)) still put a large block over the road, and it faded whenever a wizard walked through. The map lead turned to open gates: nothing spans the road. A small octagonal lodge stands on each side, tall wrought-iron leaves stand open along the road's edges, and a low wall with planting runs off from each lodge. The lane and main gates were asked for first, in place, and the gatehouse files were to be kept but left unplaced.

**Decision.**
- The lodges are building files: `gate-lodge` is 1.9 m across and `gate-lodge-main` is 2.3 m, on the road's north edge. Each has eight panelled walls, a plinth, lancets, a low hip tent roof of slate and a gold finial and cap. The building kit has no dome, so the lane lodge has the same tent roof.
- South of the road stands `gate-kiosk` instead: 1.8 m across and about 2.6 m to its finial, set 1 u back from the paving. The camera looks north, so whatever stands south of a wizard in the gate is between them. A full lodge there faded whole and left its leaf, banner and lamp floating. The rule is by height, not by name: a building no taller than `LOW_BUILDING` (5 u, `kit-scene.ts`) takes the dithered hole round a wizard behind it, like any piece, and never its volumes' whole fade. So the kiosk stays standing and a wizard against its north face still shows through it. `test/gate-kiosk-low.test.ts` fails if the kiosk's file grows past that height.
- Each lodge's banner hangs on its south face (`dress.banner` parts `hang: wall`, `out`, `top`, `scale`), with no pole. The vignette's origin sits just inside the wall, so its footprint stays on the ground the building stands on.
- The low walls are a fence style of their own, `gatewall`: the garden wall lower, with a pier every 3.2 u and a sunk panel on each face of every bay.
- The leaves are a fence run in a new style, `gateway` (`tools/kit/fences.py`). The style has no spans or posts, only one grand gate whose opening is the road between the lodges. `kit-fence.ts` draws each leaf as code-made geometry: stiles, rails, dog bars, close bars each with a gilt spear head over a gilt collar, a solid band a third of the leaf's height with its star roundel at a wizard's chest and gilt C-scrolls either side, and a crescent. The colours are vertex colours on the iron material. No alpha picture is used, so the leaves throw real shadows and need no texture.
- A gate entry takes an optional eighth field, `swing`, in degrees. Open leaves turn by it. For a run of style `gateway`, `room.py fence_walls` walls each open leaf where it is drawn, and nothing else: the run's short spans beside each lodge are not drawn, and the lodge there blocks already. Other styles keep their spans as walls and take no leaf walls.
- `tools/kit/road_gate.py` lays out the whole gate from its x and the road's two paving edges: the lodges, the leaves, the walls, the banners, the lamps and the planting. The paving edge lies half a corner outside the outermost paved corner. The lodges stand a gap outside that edge, so the road keeps its full width. `yard_buildings.py` calls it for the lane gate. `road_gate.py court` rewrites the main gate in `court.scene.json`.
- `road_gate.py` is a rule for east-west roads only. The kiosk goes south, the leaves swing west and the walls run east. Asked for any other road (`road=`), it raises an error: a north-south road would show its gate edge on to the camera, and that form isn't designed yet. Two sites carry their own numbers rather than the rule's. The main gate keeps a 0.2-corner gap at its north lodge, still enough for the leaves' stubs to stay off the paving. The lane gate's walls are 4.5 corners long, so they stay on the yard's scene. `road_gate.py court` rewrites the map editor's court scene only while its gate is what the rule makes. It refuses otherwise unless given `--force`, and `--check` only compares.

**Why.**
- A fence run already carries gates, stops at a building's face and gives collision, so the leaves needed only a new style and not a new kind of piece.
- Leaves drawn as geometry stay crisp from the game camera, and a cut-out picture would show its flat edge whenever the camera sees the leaf from the side.

**Rejected.**
- A Meshy model of the leaves: it costs credits, and its rigid bars and rings model poorly.
- An alpha card: it shows its edge when seen from the side, and its shadows don't match the bars.
- Leaves as building openings: buildings have no hinged parts.

**Consequences.**
- The scene's lamps, banners and planting at a gate move with `road_gate.py` and are not edited by hand.
- A lodge needs flat ground at its own level, and so does a banner's footprint.
