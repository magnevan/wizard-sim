# Load time
Status: active · Last touched: 2026-12-20 at 33e8c83
Record: none yet; the first measurement goes in `docs/explorations/<date>-load-time.md`. Related: [code/2026-12-14-effects-rehearsal](../decisions/code/2026-12-14-effects-rehearsal.md), [code/2026-12-03-loading-screen](../decisions/code/2026-12-03-loading-screen.md)

## Where it stands
The user finds the first load slow, locally too, with every asset cached. Astra's read (2026-12-20, unverified until measured): the largest suspect is the effects rehearsal, which simulates ~1,300 ticks and draws ~110 frames behind the loading screen. In headless SwiftShader it took `check:loading` from 22.4 s to 50.7 s; the cost on a real GPU was never measured ([#295](https://github.com/magnevan/wizard-sim/issues/295)). Nothing has been changed yet; this thread starts with measuring.

## Where the time may go

| Stage | What happens | When |
|---|---|---|
| JavaScript | Parses all room definitions (`rooms.gen.ts`, 7.1 MB raw) and every spell effect module | page start |
| Scene loading | Models, textures, scene data | each scenario change |
| Scene construction | Geometry, buildings (some ~320 ms each, [#219](https://github.com/magnevan/wizard-sim/issues/219)), batches | each scenario change |
| Shader compile | `compileAsync` of the world and both effect scenes, capped at 15 s; 11.5 s once on a GPU ([#72](https://github.com/magnevan/wizard-sim/issues/72), before later changes) | each scenario change |
| Effects rehearsal | Every spell cast once on a throwaway world | once per page |

The scenario-change rows also run when switching rooms in a running game. Asking the user whether the delay hits fresh page loads only, or room switches too, would rule the page-start rows in or out (a room switch skips the rehearsal and the JS parse).

## Related issues
[#107](https://github.com/magnevan/wizard-sim/issues/107) room data and effects eager in the bundle · [#219](https://github.com/magnevan/wizard-sim/issues/219) bake building meshes at content-build time · [#260](https://github.com/magnevan/wizard-sim/issues/260) KTX2 textures (measure texture cost before building a pipeline) · [#295](https://github.com/magnevan/wizard-sim/issues/295) GPU re-measure of the rehearsal.

## Next
- [ ] Ask the user: slow on fresh page load only, or on room switches too? On which machine?
- [ ] Instrument: one timing line per stage (fetch, construction, batching, shader compile, rehearsal, JS parse), shown in F4 Stats and printed by `npm run check:loading -- --gpu`. Several timings already exist internally.
- [ ] Measure on the laptop GPU with and without `?norehearse=1`, and record the numbers in an exploration. This closes the "not measured" gap in the rehearsal's decision record.
- [ ] Decide on the rehearsal from the numbers: keep, skip in dev, or spread over frames after play begins. The cost is a possible first-cast hitch, and weapons and guards are not warmed by it anyway.
- [ ] Shader warm-up: skip it when a room change needs no new programs, and find which programs really must be ready up front.
- [ ] [#107](https://github.com/magnevan/wizard-sim/issues/107): split the generated room data so a room loads with its scene (agrees with the world-streaming work; record in `docs/decisions/code/`).
- [ ] [#219](https://github.com/magnevan/wizard-sim/issues/219), then [#260](https://github.com/magnevan/wizard-sim/issues/260), only if the numbers show scene construction or texture decode matter.

## Done
