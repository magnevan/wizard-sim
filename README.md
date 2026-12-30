# Wizard Sim

A co-op, top-down spellcasting game inspired by Magicka: a design sandbox plus the game itself. Start with the [design vault](docs/start-here.md), the [design pillars](docs/vision.md), or the [playable state](docs/current-state.md).

**Play:** https://magnevan.github.io/wizard-sim/ (two to four players; **Open a room** on the start page and send your friends the link).

This is a fan project with no connection to Magicka's makers, and it uses none of their code or assets.

## Published pages

The live game is public. The rest are private claude.ai pages where the design was rated: links to claude.ai won't open for anyone else.

| Page | Source | What it's for |
|---|---|---|
| [Wizard Sim (the game)](https://magnevan.github.io/wizard-sim/) | `game/` | The game, deployed on every push to main. |
| [Infusion Moment](https://claude.ai/artifact/XCW1GNdL6dqsjtQKEDrmLa) | `tools/infusion-fx/` | The ball of light that goes into a wizard when they gain an element: round 2 in 3D with the game's wizard and the infirmary's well (four takes, each layer of the hit switchable), round 1's 2D sketches kept. |
| [Grass Fields](https://claude.ai/artifact/929TTjs5Xjoo86f1qaHDiE) | `tools/grass-review/` | Round 1 of the grass look: nine Codex concepts of our lawns and fields, and how each could be built |
| [The Infirmary on the Kit](https://claude.ai/artifact/9xpg4f5Ye54kgLyGKrMEvA) | `tools/infirmary-review/` (on `tools/place-review/`) | The infirmary built on the kit, on the place review template v2: what waits on whom, the concept to compare, the pieces ledger, each area and round. |
| [Spell Effects Review](https://claude.ai/artifact/Kwh9yrDCTVmnXQRcHQ6vxT) | `tools/spell-fx-review/` | The 3D spell effects one round per page, element by element (Fire first); mark each cast keep, tune or redo. |
| [Spell Ramifications](https://claude.ai/artifact/FMhzY77FbQuJJtgPxdkb9n) | `tools/spell-ramifications/` | What the element identities and the casting styles (Concentration and Bindings) change in every spell; answer each change. |
| [Elemental Arms](https://claude.ai/artifact/BVhH8ibwbLs7Zp8FcbPyB1) | `tools/weapon-variants/` | Every conjured weapon and infusion the rules allow (57), each with Codex concept art; mark keep, maybe or no (issue #4). |
| [World and Progression](https://claude.ai/artifact/YHDPMoL1keyG9AJ649mREc) | `tools/world-progression/` | The world as fields, zone strength, unlock pacing, shrines, encounters and story spines; answer the round-2 questions. |
| [Tenth Element](https://claude.ai/artifact/EFD5ENtJsssrtPZxFtX49C) | `tools/tenth-element/` | Nine candidate tenth elements with animated vignettes, to rate. |
| [Field Atlas](https://claude.ai/artifact/GcPxANHrBCEXTC3ioembus) | `tools/world-map/` | A seeded world generator, painted like an old fantasy map: fields from the land, towns where fields meet. Keep the worlds that feel right. |
| [Atlas Lettering](https://claude.ai/artifact/5SAWjZodk2BiZN2VamX4Ds) | `tools/map-labels/` | The painted world map with its names: place, reroll and style them, then save the lettered map. |
| [Story Review](https://claude.ai/artifact/Tkkn1SucsWjoESkJW5grdf) | `tools/story-review/` | Four candidate stories for the journeyman's circuit, the blind judges' pick, and the user's reactions. |
| [Spell Atlas](https://claude.ai/artifact/GiZ7G7eQ4pMqXLaPEZK6Cw) | `tools/spell-atlas/` | The whole spell tree under proposal C, as a form × cast grid, plus Structures. Rate cells and answer the questions. |
| [Weapon Moveset Review](https://claude.ai/artifact/F3FyhonePFv5JVeSLfk1U9) | `tools/weapon-moves/` | Conjured weapons and guards, move by move (rounds 1–4 rated). |
| [Survive Review](https://claude.ai/artifact/HMQPuLJQWvMsXezHSHJn1a) | files removed (`tools/CLAUDE.md`, "Retired") | The Survive mode: the arena and wave loop, every power-up as a rateable card, Rally and Echo in motion, and the open questions. |
| [Rune Economy](https://claude.ai/artifact/HnMgNHWfFop3Xhy4eRcFAe) | `tools/rune-economy/` | A rune-flow simulator: four play styles under the old flat regen or the shared budget (α, R, pool size, glyphs), runes cast over time, and its questions (answered; the shared budget is built). |
| [Enemy Roster](https://claude.ai/artifact/QSBW1MzxrF7P1cktdfnXtP) | `tools/enemy-roster/` | Thirteen candidate enemies from Magicka 1 and 2, each with a looping sketch of its tell, plus enemy and companion AI (an attack-token demo, a companion that keeps out of your aim) and seven questions. |
| [Enemy Wizards](https://claude.ai/artifact/CssUe9PniLQRJ4LkKRZo9J) | `tools/enemy-wizards/` | How enemy wizards cast our spells fairly: a scrubbable duel timeline per tier and play, the plays and honesty rules to mark, the tier knobs and seven questions. |
| [Sound Gallery](https://claude.ai/artifact/1q44UnJP32BfR4wFVfkvVi) | `tools/sound-gallery/` | First audio review. Current reviews use the [in-game Sound Lab](docs/presentation/sound.md). |
| [Training Grounds Blueprint](https://claude.ai/artifact/KKuX6w48CM9KCwZtHB7rzf) | files removed (`tools/CLAUDE.md`, "Retired") | The academy's outdoor training ground as a concept: what it's for, seven shapes, a terraced plan to refine before any art. |
| [Opening Segment](https://claude.ai/artifact/22rU6WpjmMRHrToc5YbiPi) | `tools/segments/01-opening/` | The working document for the game's opening: beats 1 to 7, their maps at true scale with a camera preview, and what's still open |
| [The Morning Everything Breaks](https://claude.ai/artifact/9DwUCZHa8ibckf2vWiFews) | `tools/element-order/` | The opening's route: the order you learn the elements in, a fix and a fight at each stop, the creatures and the machine family, with Codex concept images and questions. |
| [Goblin Warband Art](https://claude.ai/artifact/4WNayLNFUL2TNuffPfTMsJ) | files removed (`tools/CLAUDE.md`, "Retired") | The goblin warband bought from PixelLab as 8-direction sprites, in a mock fight, with a run cycle, marks per goblin and questions on size, animation and wiring; then the same goblins and the wizard from 3D models (Meshy), a real-time 3D test, and the whole band in the game. |
| [Outdoor Art Kit](https://claude.ai/artifact/QNKgjigTb14KmCe8mod1kT) | `tools/outdoor-kit/` | A mock training yard for the outdoor sword lesson, under both cameras, with the proposed PixelLab purchases to approve. |
| [Academy Art Trial](https://claude.ai/artifact/S2wttPmXSg7YXZhJQbL4gN) | `tools/art-trial/` | Five art sources (code-drawn, PixelLab, Gemini) drawing the same academy props on the game's real floor, with ratings and questions. |
| [Spell VFX gallery (retired)](https://claude.ai/artifact/F2LeDE6z1FWx3HuAPsP9Vz) | `docs/archive/spell-vfx-gallery.md` | Retired 2026-11-22 (replaced by the VFX Lab). Looping pixel-art vignettes of the spells and enemy deaths; the artifact stays up read-only as the record of its ratings. |
| [Balance Notes](https://claude.ai/artifact/5cTMLv4PTnGvGS3QCBdDHg) | `tools/balance-notes/` | The balance harness's measurements, with questions. |
| [Engine Choice](https://claude.ai/artifact/LyrRxR1uZjwDFibLNL4Y4c) | files removed (`tools/CLAUDE.md`, "Retired") | The stack comparison behind PixiJS v8 + our own sim (decided). |
| [Pixel Battlefield](https://claude.ai/artifact/BwW5WDghxYLXBniwYYBuRi) | files removed (`tools/CLAUDE.md`, "Retired") | The chosen art direction, full screen, with structures and the rune HUD. |
| [Art Style Explorer](https://claude.ai/artifact/33DELSAis34SSDvLJ69rwG) | files removed (`tools/CLAUDE.md`, "Retired") | The same fight in six art directions (rated; the Pixel Battlefield look won). |
| [Spell Wishlist Gallery](https://claude.ai/artifact/5GLNfuBM3npBdMBLefATSQ) | `tools/spell-gallery/` | The early animated wishlist scenes (rounds 1–3 rated). Superseded by the Spell VFX gallery for current visuals. |
| [Spell Tree Explorer](https://claude.ai/artifact/88XcXP6YU3iL35bTYuNL3X) | `tools/spell-tree/` | The older proposals A and A.1 (superseded by the Atlas). |
| [Skeleton prototype](https://claude.ai/artifact/HmEKJfEUvzY7amrNTCXHSv) | `prototypes/01-skeleton/` | The first playable (Proposal A). Superseded by `game/`. |

## Docs
- `docs/vision.md`: pillars and the big open questions
- `docs/current-state.md`: what's true now, each line linked to its decision, and the live open questions
- `docs/decisions/README.md`: what was decided and why: one record per decision in `design/` and `code/`, listed by `node tools/docs-check/decisions.mjs`; `log.md` holds everything up to 2026-11-30
- `docs/ideas/`: one file per mechanic (index and statuses in `docs/ideas/README.md`)
- `docs/explorations/`: dated thinking sessions (index in `docs/explorations/README.md`)
- `docs/world/`: living pages about the setting (`elements.md`: each element's essence)
- `docs/campaign/`: how campaign segments are made, one folder per segment, and `canon.md`, the story facts the user has approved
- `docs/reference/`: Magicka notes and research on other games
- `docs/archive/`: old worklogs

## Code
- `game/`: the game (TypeScript, PixiJS v8, a deterministic sim, rollback netcode over WebRTC). See `game/README.md`.
- `tools/`: the review pages above (plain HTML/JS, published as artifacts)
- `prototypes/01-skeleton/`: the first TypeScript + Vite + Canvas2D skeleton, superseded by `game/` (`npm install && npm run dev`)
