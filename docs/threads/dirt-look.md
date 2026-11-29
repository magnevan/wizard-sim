# Dirt and earth, and where they meet other ground

Status: round 1 built and on the review page, waiting for the user's marks · Last touched: 2026-11-29
Record: [dirt](../explorations/2026-11-29-dirt.md) · review page [Dirt and Earth](https://claude.ai/artifact/3ZeWibzLq69nqqWPeQvAyh) (`tools/dirt-review/`) · the model followed: [grass fields](../explorations/2026-11-27-grass-fields.md) · where it started: [the infirmary on the kit](infirmary-kit.md), its review's rv-5 · branch `worktree-dirt-look` (off `worktree-infirmary-kit`, to merge back there)

## Why this thread

The user, on the infirmary's worked fields (rv-5, 2026-11-29): "Looks better. We can keep it, but we still need to leave this open. I think another agent should do a dedicated dive into how to make dirt look good, including transitions to grass and other surfaces." Earlier (rv-4): the fields' ground "doesn't look like the ground they're sitting in is worked at all". Starting the dive: "It should feel varied and natural, it should feel like its not a flat plane you're looking at ... random bare patches surrounded by grass or tile. Worked fields. Dirt roads. Dirt meeting a waterfront."

## The brief

Every kind of bare ground, at the game camera, and every edge where it meets something else: worked earth (the fields), worn paths, plain dirt and sand floors, joints in paving, and the edges (earth to lawn, paving, sand, water, the foot of walls and props). Build in the infirmary; keep the grass's systems (`kit-ground.ts`'s ground map and margin grass); procedural ground and Codex tiles are allowed; don't change the courtyard's look without saying so.

## Next

- [x] Research, Codex targets, built in the infirmary, three critic rounds (4, 5, 6/10), review page (2026-11-29). The courtyard is unchanged (its `dirt` floor kept; the new natural floor is `earth`).
- [ ] **Resume here:** read the review page's db (`ratings`: `b-fields`, `b-fieldsclose`, `b-paths`, `b-road`, `b-beach`, `b-shoreclose`, `b-joints`; `answers`: `r1-verdict`, `q-fields-size`, `q-next`, `general`) and act on it.
- [ ] Then, by the user's `q-next`: cart tracks (a `wear` style with ruts, a grass crown, puddles), ground types from the vocabulary sheet, or spells marking the ground; and merge into `worktree-infirmary-kit`.
- [ ] Measure the ground's cost on the user's laptop (with the grass's).

How to see a change: a ground-map change (`buildGround`) needs the dev server restarted before `/__map/view` shows it; the hidden render page keeps its map across hot reloads (the exploration's "two things found").
