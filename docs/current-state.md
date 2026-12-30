---
cssclasses:
  - ws-polished
---

# Current state

Implemented behavior in this checkout. See [Story canon](campaign/canon.md) for approved story and [Work in progress](work-in-progress.md) for open reviews. The game code and data own exact values. Links marked D point to the decision records (most to the closed log).

Play it: https://magnevan.github.io/wizard-sim/ (code in `../game/`, commands in `../game/README.md`).

**The game is in 3D since 2026-11-25** ([the port](threads/port-3d.md)): the page is `index.html` (a bare address opens the dev landing page, `client/src/landing.ts`: scenarios and tool links; an address with a ?query or #anchor loads the game, `client/src/main3d.ts`, `view3d/`), offering the opening as the campaign, then the random lands, Survive, the practice ground and test rooms. Every spell draws: the Fire spray, the Arcane beam, the Frost ring and the Earth rock as finished 3D effects ([spell effects in 3D](threads/spell-effects-3d.md); each leaves an aftermath, such as smoke, ash, rime or gravel), the rest as a plain shape of what it hits until that thread redraws them. Shield's barriers are a pane of gold glass on a seam etched in the floor, rippling where they're hit, cracking as they weaken and shattering when broken (a draft: `view3d/fx/force-field.ts`). A hit tips the body back from its feet, away from whoever dealt it, and flashes it softly white (a beam or spray held on it only glimmers), and statuses hang off the body as they did in the pixel game: flames and embers on the burning, glints and cold breath on the chilled and frozen, sparks on the stunned, drips on the wet (`view3d/fx/statuses.ts`). Effects can bend what's behind them (heat haze round the Arcane beam: `FxStage.distort`). F1 opens the help panel, with a live 3D preview of the chosen cast. The pixel game (`classic.html`), its labs (the VFX Lab, the Model Viewer) and its test rooms (the Arena, the tutorial, the Academy) were deleted on 2026-11-30 ([decision](decisions/design/2026-11-30-pixel-game-retired.md); git history has them). The sim keeps the Sanctum, Survive, the battery, the drill yard and the terraces, with their maps and tests, but the page can't open them until each has a 3D scene. The rules on this page are the sim's and hold in 3D; a note on how something is drawn that doesn't say 3D describes the retired pixel game, kept as the look to port.

## Areas

Each page holds the implemented behaviour for one area; the code and data own the exact numbers.

- [Controls and spell grammar](current-state/controls.md): Keys, mouse, gamepad, the spell grammar (form × cast + payload) and what every plain form does.
- [Runes and regen](current-state/runes.md): Rune pools, shared regen, and per-form stacking.
- [Shield and Sigil](current-state/shield-sigil.md): Barriers, wards and walls; Concentration and Bindings; wards, coats and walls; Sigil devices, turrets, glyphs, Haste and auras.
- [Weapons and guards](current-state/weapons.md): Weapons, the imbued burst, the nine guards, mixing, resistance.
- [Rooms](current-state/rooms.md): What holds in every room: maps and scenarios, the camera, bodies, enemies' attacks, allies. The places: [the opening](current-state/rooms-opening.md), [the generated lands](current-state/rooms-lands.md), [test rooms and the stories' last fights](current-state/rooms-tests.md), [Survive and the Sanctum](current-state/rooms-survive.md).
- [Statuses](current-state/statuses.md): Chill, wet, burning, shock and the other statuses, with their numbers.
- [Sound](current-state/sound.md): Spell audio, the engine, and how every sound varies.
- [Netcode and determinism](current-state/netcode.md): Rollback, remote aim, drop-out and rejoin, local co-op, perf tools, replay expectations.
