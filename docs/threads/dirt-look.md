# Dirt and earth, and where they meet other ground

Status: not started; brief written 2026-11-29 for a fresh session · Last touched: 2026-11-29
Record: none yet (start `docs/explorations/<date>-dirt.md`) · the model to follow: [grass fields](../explorations/2026-11-27-grass-fields.md) and its review page [Grass Fields](https://claude.ai/artifact/929TTjs5Xjoo86f1qaHDiE) · where it started: [the infirmary on the kit](infirmary-kit.md), its review's rv-5

## Why this thread

The user, on the infirmary's worked fields (rv-5, 2026-11-29): "Looks better. We can keep it, but we still need to leave this open. I think another agent should do a dedicated dive into how to make dirt look good, including transitions to grass and other surfaces." Earlier (rv-4): the fields' ground "doesn't look like the ground they're sitting in is worked at all". Bare earth will be in most outdoor places, as the grass will, so it deserves the same depth the grass got.

## The brief

Every kind of bare ground in the game, at the game camera, and every edge where it meets something else:

- **Worked earth**: the infirmary's crop fields (`soilPatch` and `soilRidges` in `game/packages/client/src/lab/kit-render.ts`; `setpiece.field-*` in `tools/kit/kit.json`, crops in `field()` in `lab/foliage.ts`). Now: ridges and furrows from geometry, a darker tint of the path dirt, smooth and plain up close.
- **Worn paths**: `ground.wear` objects, painted into the lawn by the ground shader (`lab/kit-ground.ts`: the R channel of the ground map, the weathered paving's earth tile).
- **Plain dirt and sand floors**: the kit floors `dirt` and `sand` (`game/content/generated/textures/dirt.png`, `sand.png`, triplanar in `kit-render.ts`), the beach, earth in pots and troughs.
- **Joints and breaks in paving**: the `weathered` floor's earth between stones (`lab/kit-stones.ts`).
- **The edges**: earth to lawn (fields, paths), earth to paving, earth to sand, earth at the foot of walls, props and plants.

The target for worked earth is the Codex repaint of our own frame (`docs/reference/infirmary-kit/fields/fields-paint.png`, beside ours in `tools/infirmary-review/img/fields-target.jpg`): crumbly chocolate earth with thin dark furrow lines, a grassy headland with tall tufts round each field, trodden paths between fields.

## How to work (as the grass dive did)

1. Research and concepts: what makes bare earth read well from a steep stylised camera; Codex repaints of our frames (free, `tools/concept-gen/gen.sh`) as targets; a review page for the user's marks.
2. Build in the infirmary (it has fields, paths, sand, paving and lawn in one place), judged in the whole scene at the game camera, before and after shots 1:1 (same camera, nothing else changed).
3. Codex critic rounds on the renders (text only, frames plus notes), weighed, not just followed.
4. Keep the grass's systems: extend `kit-ground.ts`'s ground map and margin grass rather than starting a second ground system.

Constraints: procedural floors and ground are allowed (the no-code-drawn rule is for buildings and set pieces); painted tiles from Codex; never warp the courtyard's look without saying so (it shares the dirt floor and the ground shader).

## Next

- [ ] Start: a session in its own worktree off `worktree-infirmary-kit` (it has the grass and the fields), merged back there when done.
