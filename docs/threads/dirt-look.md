# Dirt and earth, and where they meet other ground

Status: round 2 (paths after d2, paths round the fields, leaf litter under trees) on the review page, round 2 answered (tune: fields' paths and road good, rocks a little large: made smaller) · Last touched: 2026-11-29
Record: [dirt](../explorations/2026-11-29-dirt.md) · review page [Dirt and Earth](https://claude.ai/artifact/3ZeWibzLq69nqqWPeQvAyh) (`tools/dirt-review/`) · the model followed: [grass fields](../explorations/2026-11-27-grass-fields.md) · where it started: [the infirmary on the kit](infirmary-kit.md), its review's rv-5 · branch `worktree-dirt-look` (off `worktree-infirmary-kit`, to merge back there)

## Why this thread

The user, on the infirmary's worked fields (rv-5, 2026-11-29): "Looks better. We can keep it, but we still need to leave this open. I think another agent should do a dedicated dive into how to make dirt look good, including transitions to grass and other surfaces." Earlier (rv-4): the fields' ground "doesn't look like the ground they're sitting in is worked at all". Starting the dive: "It should feel varied and natural, it should feel like its not a flat plane you're looking at ... random bare patches surrounded by grass or tile. Worked fields. Dirt roads. Dirt meeting a waterfront."

## The brief

Every kind of bare ground, at the game camera, and every edge where it meets something else: worked earth (the fields), worn paths, plain dirt and sand floors, joints in paving, and the edges (earth to lawn, paving, sand, water, the foot of walls and props). Build in the infirmary; keep the grass's systems (`kit-ground.ts`'s ground map and margin grass); procedural ground and Codex tiles are allowed; don't change the courtyard's look without saying so.

## Next

- [x] Research, Codex targets, built in the infirmary, three critic rounds (4, 5, 6/10), review page (2026-11-29). The courtyard is unchanged (its `dirt` floor kept; the new natural floor is `earth`).
- [x] Round 1 answered (2026-11-29): go, keep the narrower fields, ground types next; paths too smooth ("no rocks"), too few paths between fields. Round 2 built for those.
- [ ] **Resume here:** read the review page's db (`answers`: `r2-verdict`, `general`; `ratings`: `r2-paths`, `r2-pathclose`, `r2-fields`, `r2-fieldsclose`, `r2-road`, `r2-trees`, and round 1's `b-*`) and act on it.
- [ ] Then more ground types (the user's `q-next`): dry cracked earth, scree; cart tracks; and merge into `worktree-infirmary-kit`.
- [ ] Measure the ground's cost on the user's laptop (with the grass's).

How to see a change: a ground-map change (`buildGround`) needs the dev server restarted before `/__map/view` shows it; the hidden render page keeps its map across hot reloads (the exploration's "two things found").
