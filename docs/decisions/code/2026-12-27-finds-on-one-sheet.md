---
status: accepted
date: 2026-12-27
topic: Content pipeline
---
# The lands' small finds share one picture, and are set by where they belong

**Decision.** Some seventy small things (a chopping block, washing on a line, a milestone, gnawed bones, a snowman) lie about on the generated lands. `tools/kit/fit_finds.py` fits their models into the kit and puts all their pictures on one sheet, `textures/finds.png`; `tools/wilds/finds.mjs` says where each goes.

- **One sheet, one material.** Each model came with a picture of its own. Kept that way, every kind in view would be its own texture and its own material. On the sheet (2,048 by 4,096, 256 px for a small thing, 512 for a tent) they are 5 MB on the graphics card together, and the kit's batches can merge different kinds.
- **They belong to something.** A door gets one or two from the household's things, a yard one bigger one, a goblin tent what goblins leave lying, a field a scarecrow or a rick, a road its milestones and cold camps. A town of the dark has what people drop when they run. The chalk hills and the mountain pass add their own. Only stones, molehills and dead wood lie in open country alone; an odd thing standing by itself on empty grass looked placed.
- **They come last, with dice of their own,** on ground nothing else took, clear of every house's walls. Those by the roads and in open country keep out of a fight's picture, and nothing that stops feet stands where people fight. So everything else on a land stands where it stood without them, and a change here moves nothing.
- **Low things are walked through** (`walked` in kit.json), the rest stop feet with a footprint a little smaller than they look.
- **The goblins' tents differ.** Three in four become one of five others, where there is room.
- **Ribs of slate break through the mountain pass,** up to four together, all lying one way as folded rock does, at a slant to the wind that lays the snow. A third of each is in the ground, so one walks over them.
- **Kerb slabs join up the rings of standing stones** (2026-12-28, the exception to the dice: `places.mjs` lays them with their ring). Eight low slabs lie one to a gap, one gap in five left bare and none on a road, a track or a way in. One walks over them, so a ring still stops nobody where it didn't before. They take their ground like the ring's stones do, so on a land with a ring what is laid later can stand a little elsewhere. All eight were cut from one model, so they share one square of the sheet (`PICTURE` in `fit_finds.py`); their paint was toned to the standing stones', since Meshy's came out pale with acid moss. Sunk a third like the slate they vanished under the ferns, so they lie a sixth deep.

**Not chosen.** Placing them in the client, as the [wild plants](2026-12-27-wild-plants.md) are: a cart one walks through is wrong, so the sim has to know them. The kept roads (`#trip` to `#trip6`) don't have them until they are made again.
