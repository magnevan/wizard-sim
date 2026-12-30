---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# The king's hollow on a land is read from the room it was tuned in

**Context.** The oath's last fight was tuned in a room of its own (`tools/kit/scenes/oath.scene.json`): a chalk hollow of one size, with one way out and a barrow whose door the king comes through. Its numbers (the ring of doors, the marching ranks) only work there.

**Decision.** `tools/wilds/oath-land.mjs` reads the room's scene and lays the same objects at the same distances from the hollow's middle. The generator gives it the ground: a flat floor and the sides as high as in the room. No road, tree or loose thing may lie inside its circle, and the white track in is the only way. A change to the room is on the land the next time one is made.

**The story is last in `TROUBLES`** (`land-story.mjs`), so that the lands dealt before it keep the story they had.

**Only what changes is `live`.** A piece marked `live` in the scene is left out by the kit and drawn by `story-things.ts`, which knows only the kinds in `AFTERWARDS`. Ingrid's cart was marked so, and was drawn by nobody.

**Rejected.** A copy of the hollow's layout in the generator: two to keep the same, and the fight fails quietly when they differ.

**Trade-off.** The hollow is wide, and needs level ground far from the villages. Of ten fresh seeds four gave a whole land, in under 20 minutes with two dealers on a busy machine; dealing tries seeds until it has enough. Only two test wizards play a dealt land, and only the story’s own places: one wizard alone doubles the time a publish waits.
