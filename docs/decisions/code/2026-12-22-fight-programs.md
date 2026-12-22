---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The rock wall and the goblins are ready before the fight, and a bench checks it

**Context.** The court fight (`game/bench/court-horde.json`) hitched twice on the laptop, 290 and 369 ms, at the same point in every run: two shader programs compiled mid-fight. Both were cast stone's. `Batch.stoneBuf` made its material at the first rock wall, so no warm-up had seen it, and the material got its rock tile only once that had downloaded, which changed the program and built it again a few frames later. On the game's own page a third was built too: the first goblin's body, whose program no wizard shares (93 KB of source).

**Decision.**
- The rock tile and its height map load with the other painted textures (`fxTexLoad`), and the stone buffer is made with the rest of the batch, with its tile or, if that failed to load, without it for good. The effects' warm-up compiles it once.
- The rehearsal casts a rock wall, so its first draw and its textures' upload happen there.
- The wardrobe ([code/2026-12-21-wardrobe-warmup](2026-12-21-wardrobe-warmup.md)) has a goblin beside the wizard. The other enemies and the soldier build nothing new after these two.
- `node scripts/new-programs.mjs --bench court-horde` plays a bench on the game's page after its loading screen and fails on any program built during it. `window.__bench` is there on the game's page for that.

**Rejected.**
- Giving the material its texture before it has loaded: one program too, without waiting, but a wall cast before the file is there, or when it fails, would be near black instead of its vertex colours.
- Every enemy's model in the wardrobe: six more models to download before play, for programs the first goblin already has.

**Consequences.** The rock tile and its height map (2.1 MB) download before the effects are made, beside about 19 MB of other painted textures, and the goblin (0.9 MB) with the scene; both used to come mid-fight. Two more programs at load in the court (289 against 287) and one more spell in the rehearsal (170 ticks). An enemy whose material differs in kind (another map, no skin) needs its model in `WARDROBE`. Not covered: a shield's coats and wards still compile at the first of each mix, by design ([code/2026-12-10-pane-shader-per-coats](2026-12-10-pane-shader-per-coats.md)); [#462](https://github.com/magnevan/wizard-sim/issues/462).
