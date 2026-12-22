---
status: accepted
date: 2026-12-22
topic: 3D view
---
# What a court fight shows is compiled before it, and a bench checks it

**Context.** The court fight (`game/bench/court-horde.json`) hitched on the laptop for 290 and 369 ms in `npm run profile`, always at tick 1388, where two programs compiled: a rock's (52 KB of source) and the glass figure a blink leaves (3 KB). The profile's page has no loading screen, so no rehearsal: in the game the rock is ready by then, and only the blink's compiled there. Playing the fight on the game's own page found more that did compile in play:
- Cast stone, twice: `Batch.stoneBuf` made its material at the first rock wall, and it got its rock tile only once that had downloaded, which changed the program.
- The first goblin's body, whose program no wizard shares (93 KB).
- The star over a wizard whose binding comes back (`cast-cues.ts`): its mesh had no attributes until first used, and which attributes a mesh has is part of three's program key, so the warm-up compiled another program.

**Decision.**
- The rock tile and its height map load with the other painted textures (`fxTexLoad`), and the stone buffer is made with the rest of the batch, with its tile or, if that failed to load, without it for good. The effects' warm-up compiles it once.
- The blink's first glass pane and the star's buffers are made with the effects, with the attributes they will have.
- The rehearsal casts a rock wall and a blink, so their first draws and uploads happen there.
- The wardrobe ([code/2026-12-21-wardrobe-warmup](2026-12-21-wardrobe-warmup.md)) has a goblin beside the wizard. The other enemies and the soldier build nothing new after these two.
- `node scripts/new-programs.mjs --bench court-horde` plays a whole bench on the game's page after its loading screen and fails on any program built during it. `window.__bench` is there on the game's page for that; the game's own loop stands by meanwhile, and it refuses in a match.

**Rejected.**
- Giving the material its texture before it has loaded: one program too, without waiting, but a wall cast before the file is there, or when it fails, would be near black instead of its vertex colours.
- Every enemy's model in the wardrobe: six more models to download before play, for programs the first goblin already has.

**Consequences.** The rock tile and its height map (2.1 MB) download before the effects are made, beside about 19 MB of other painted textures, and the goblin (0.9 MB) with the scene; both used to come mid-fight. The rehearsal is 170 ticks longer. `npm run profile` still shows first-use compiles the game doesn't have: judge those with the new check, or profile with `--warm`. An enemy whose material differs in kind (another map, no skin) needs its model in `WARDROBE`. Not covered: a shield's coats and wards still compile at the first of each mix, by design ([code/2026-12-10-pane-shader-per-coats](2026-12-10-pane-shader-per-coats.md)); [#462](https://github.com/magnevan/wizard-sim/issues/462).
