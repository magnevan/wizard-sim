# Load time
Status: active · Last touched: 2026-12-20 at 9bcd6137
Record: [first measurement](../explorations/2026-12-20-load-time.md), [code/2026-12-20-load-timing](../decisions/code/2026-12-20-load-timing.md). Related: [code/2026-12-14-effects-rehearsal](../decisions/code/2026-12-14-effects-rehearsal.md), [code/2026-12-03-loading-screen](../decisions/code/2026-12-03-loading-screen.md)

## Where it stands
The user finds loading slow, on a fresh load and on room switches, locally too. Every load now times its stages (`[load]` console lines, F4 Stats, `npm run check:loading -- --gpu`). One headless run with a cold shader cache: boot 88 s (shaders 26, rehearsal 18, ground bake 17, settle 12), switch to practice 27 s (shaders 15, fetch 12). The rehearsal is one large cost among several. Nothing has been made faster yet.

## Where the time may go

| Stage | What happens | When |
|---|---|---|
| JavaScript | Parses all room definitions (`rooms.gen.ts`, 7.1 MB raw) and every spell effect module | page start |
| Scene loading | Models, textures, scene data | each scenario change |
| Scene construction | Geometry, buildings (some ~320 ms each, [#219](https://github.com/magnevan/wizard-sim/issues/219)), batches | each scenario change |
| Ground bake | The floors' colour baked round the camera, in the first frame; 15 to 17 s at boot | page load |
| Shader compile | `compileAsync` of the world and both effect scenes, capped at 15 s; 11.5 s once on a GPU ([#72](https://github.com/magnevan/wizard-sim/issues/72), before later changes) | each scenario change |
| Effects rehearsal | Every spell cast once on a throwaway world | once per page |

The scenario-change rows also run when switching rooms in a running game. A room switch skips the rehearsal and the JS parse, and the user sees both as slow.

## Related issues
[#107](https://github.com/magnevan/wizard-sim/issues/107) room data and effects eager in the bundle · [#219](https://github.com/magnevan/wizard-sim/issues/219) bake building meshes at content-build time · [#260](https://github.com/magnevan/wizard-sim/issues/260) KTX2 textures (measure texture cost before building a pipeline) · [#295](https://github.com/magnevan/wizard-sim/issues/295) GPU re-measure of the rehearsal.

## Next
- [ ] Measure in a visible browser window, first visit and reload: the numbers so far are headless with a cold shader cache. The user can read their own from F4 Stats or the console.
- [ ] Ground bake (15 to 17 s at boot): find what it waits on; try warming the shaders before it.
- [ ] Settle (11 to 12 s for two frames at boot) and the room switch's fetch (12 to 14 s against 1.5 s at boot): explain.
- [ ] Decide on the rehearsal from the numbers: keep, skip in dev, or spread over frames after play begins. The cost is a possible first-cast hitch, and weapons and guards are not warmed by it anyway.
- [ ] Shader warm-up: skip it when a room change needs no new programs, and find which programs really must be ready up front.
- [ ] [#107](https://github.com/magnevan/wizard-sim/issues/107): split the generated room data so a room loads with its scene (agrees with the world-streaming work; record in `docs/decisions/code/`).
- [ ] [#219](https://github.com/magnevan/wizard-sim/issues/219), then [#260](https://github.com/magnevan/wizard-sim/issues/260), only if the numbers show scene construction or texture decode matter.

## Done
- [x] Asked the user: fresh loads and room switches both.
- [x] Stage timing in the console, F4 Stats and `check:loading`.
- [x] First run with and without `?norehearse=1` on the laptop GPU: the rehearsal is 18 s of an 88 s cold boot.
