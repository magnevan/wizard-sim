# packages/sim (guidance for Claude)

- The sim must stay pure. If `purity.test.ts` fails, fix the code; don't loosen the test unless the user agrees. Everything gameplay-related goes in `buffers()`.
- The golden hash changes only on purpose. Re-record it in `test/golden.json` and say why in your reply and in the commit.
- The spell rules' source of truth is `tools/spell-atlas/rules-d.js` (rule set D; its text runs ahead of the sim: `docs/threads/spell-rules-d.md`). After changing it, run the Atlas audits and then `npm run sync-rules`.
- After a sim or rules change, run `npm run audit`, `balance`, `balance:weapons` and `scaling` and commit their `tools/*-report.json` with the change, so the committed reports describe the committed game.
- **Rooms:** never edit `src/rooms.gen.ts` or `src/rooms/*.gen.ts` by hand. A room's layout is its own module, fetched by `loadRoom(id)` (`rooms/load.ts`): await it before `createWorld` in that room ([record](../../../docs/decisions/code/2026-12-21-rooms-load-on-entry.md)); tests preload all. The rooms are LDtk maps in `game/content/maps` (`content/README.md`): change them (the LDtk JSON, or `npm run content -- grid <room> --write`), then `npm run content:build` and `npm run content:check`. The court comes from its kit scene instead: after editing `tools/kit/scenes/court.scene.json`, run `python tools/kit/room.py court`, then `npm run content:build` (a Save in the map editor does both). A ported or edited room that should play the same must keep the golden hash and its bot runs' hashes.
- **Quick sim questions:** write `shots/tmp/<name>.probe.ts` (wrap it in `it('probe', ...)`, see `tools/example.probe.ts`) and `npm run probe -- shots/tmp/<name>.probe.ts`; console.log prints.

Code rules (each guards against a bug that has happened here):
- **Rune pools:** loops over pools run `1..KEYED_EL` and cost through `poolCost`; Ice has no pool (max 0), so nothing may charge, grant or pick it directly.
- **Directions** passed to `addKnock` / `hitOpts` are unit vectors: normalise, or pick an explicit axis; no `dx || 1` fallbacks.
- **Credit:** every `ignite` / hit names its real source (the caster or attacker), never `b.burnSrc[target]`.
- **Removing or renaming a config field:** grep its dotted id in `tuning.ts` HELP and in the client (a test covers the tuning part).
