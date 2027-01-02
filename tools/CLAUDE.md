# tools/ (guidance for Claude)

Each tool's README says what it is, how to run it and where its feedback lives (artifact URL, db collections, doc ids). Read it before working on that tool or its review. Review pages copy small helpers between them (`core.js`, `fx.js`, `pixel.js`, `stage.js`): before editing one, find its other copies and change them together.

## Codex in a cloud session

Only when a task needs it (it is left out of the setup script on purpose). The `wizard-sim` environment already allows `auth.openai.com` and `chatgpt.com`; Codex runs on the user's ChatGPT subscription, not an API key.

1. `npm i -g @openai/codex` (about 5 s).
2. Run `codex login --device-auth` in the background, read the link and code from its output, and give both to the user; it finishes once they enter the code. `codex login status` should then say "Logged in using ChatGPT". The login lives in the container, so every new session signs in again.
3. Send jobs with `codex exec "<task>"`, read-only by default (`-s read-only`); allow writes only for a job meant to change files. Parallel jobs share the subscription's Codex allowance.
4. For pictures, run `CODEX_EXE=$(which codex) bash tools/concept-gen/gen.sh <prompt> <out-dir> [refs]` (the script has no execute bit, and looks for the Windows app unless `CODEX_EXE` is set). Two at a time worked for 15 images on 2026-12-14.

Its blocked calls to `ab.chatgpt.com` and `*.oaiusercontent.com` don't stop a job; leave them blocked unless one fails because of them.

## Active

- `map-editor/`: the 3D scene editor the user and Claude share; `cli.mjs`, feedback in pins.
- `kit/`: the modular kit: pieces, scenes and the compiler.
- `place-review/`: the place review page template (v2); follow the loop in its README.
- `place-plans/`: stage 1 plans for places, and verdicts on the yard, infirmary and courtyard plans.
- `infirmary-review/`: The Infirmary on the Kit (a place-review page).
- `building-art/`: place art from Codex and Meshy.
- `concept-gen/`: concept images from the Codex image model.
- `meshy/`: Meshy's v2 API from a cloud session (`meshy.py`, the call ledger) and `respace.py`, which spreads a sheet before it's modelled.
- `art-import/`: scripts turning bought art into game assets.
- `sprites-3d/`: characters from 3D models (export for the 3D game).
- `faces/`: where the eyes and lips are on everybody who speaks, so that they talk and blink; run it for a new speaker or a changed model.
- `motion-check/`: measures a model's moves and draws them so that motion shows (snaps, slow blows, flat blades, sliding feet). Run it on every new or changed move before the user sees it; how is in its `README.md`.
- `grass-review/`, `dirt-review/`: the grass and bare-ground looks.
- `wildlife/`: makes the small wild animals (rabbit, birds, fox and others) by script from two drawings each: `build.py <drawings>`; `look.mjs` draws them without the game. why: code/2027-01-02-small-animals-sculpted-by-script
- `wilds/`: the land generator (`land/`) and `camp-scene.mjs <seed>`, which cuts a goblin camp out of a generated land as a kit scene (trial). `route.mjs <from> <to>` lists the seeds with a good road, and `trip-scene.mjs [road] [seed] [story]` makes a road through one of them into that road's scene (`trip` to `trip6`): `roads.mjs` says which stories there are and deals their places, `places.mjs` lays each place out; then `python3 tools/kit/compile.py <road> --room` and `npm run content:build`. `region-scene.mjs <id> [seed]` makes a wide land instead: a whole piece of the land with its places, all the roads between them, tracks, water and open country (`region.mjs <from> <to>` lists the seeds with a good piece, and why each is chosen). `village.mjs` lays out a wide land's villages, and `yards.mjs` lists what stands behind their houses, as plain data. The roads' own tents, graves and toll bar are fitted by `kit/fit_wilds.py`. `settle.mjs <scene>` lets a compiled land settle: years of rain, feet, leaves and moss into a file the game draws (`?settled=0` leaves it out; `--lands` does the dealt ones; `weathering.json` holds each place's rules; run it again after the scene changes).
- `laptop/`: a queue for tests that need the user's laptop and its graphics card; it runs them alone when nobody uses it, also without a connection.
- `map-critic/`: agents that know nothing look at pictures of a generated land and say where it stops feeling like a place; each flaw is led back to the generator. The `map-critic` skill runs a round.
- `spell-fx-review/`: Spell Effects Review, one round per page.
- `vfx-loop/`: prompts for agents iterating a spell effect.
- `infusion-fx/`: the Infusion Moment effect.
- `magicka-study/`: sheets read from Magicka 1's effect files.
- `port-3d-review/`: The Court in 3D, step 0 of the port.
- `segments/`: one working document per campaign segment.
- `opening-paper-map/`: the whole opening on one to-scale sheet, for the user to mark up into the district.
- `element-order/`: the order elements are learned in the opening.
- `weapon-variants/`: every weapon and infusion the rules allow.
- `spell-atlas/`: the spell tree as a form x cast grid; `rules-d.js` is the rules' source of truth (the game's since 2026-12-13; `rules-c.js` is the old set).
- `spell-tree/`, `spell-ramifications/`, `spell-gallery/`, `weapon-moves/`: spell and weapon design pages with ratings.
- `rune-economy/`, `balance-notes/`: rune-flow simulator; balance harness findings.
- `enemy-roster/`, `enemy-wizards/`: enemies, companion AI, enemy casters.
- `world-progression/`, `world-map/`, `map-labels/`, `tenth-element/`, `story-review/`: world, map and story design pages.
- `sound-gallery/`, `sfx/`: game sounds to rate; ElevenLabs generation.
- `reports-inbox/`: the Apps Script that takes F9 reports into the user's Google Drive, and how to read one.
- `servers/`: terminal manager for local game servers across worktrees.
- `docs-check/`: link and decision-record checks for the docs, the list of records (`docs/decisions/index.md`, not committed), and `agent-files.mjs`, which keeps `AGENTS.md` a pointer to the `CLAUDE.md` files.
- `ci/`: `same-code.mjs` lets a slow check take the result of an earlier run on the same files (why: code/2026-12-29-checks-in-parts).
- `fight-changes/`: the CI check that a PR which rewrites the rules of fights tags a decision record, or says why no fight changed (rule in `rule.mjs`).
- `pr-pictures/`: `add.mjs` puts stills on a pull request in one command; `check.mjs` is the CI check that wants them (rule in `rule.mjs`, how to use it in the root `CLAUDE.md`).
- `regen.mjs`: rebuilds every committed generated file (scenes, kit JSON, stone layouts, rooms, `rooms.gen.ts`) in order; run it after merging main. `merge-generated.mjs` is the merge driver that keeps one side of those files during the merge (`--install` once per clone).
- `prune-worktrees.mjs`: the SessionStart hook that removes finished worktrees (rules in its header and the root `CLAUDE.md`). Never junction `node_modules` across worktrees.
- `disk-tidy.mjs`: the SessionStart hook that keeps the disk from filling (slim worktrees, old shots, warnings); `git-gc.mjs` packs the repo by hand.

## Retired

- `art-trial/` and `outdoor-kit/` (pixel-game era) stay: props in `game/content/assets/props/` name their scripts as the recipe they came from.
- Removed on 2026-12-30, with the old paintings of the infirmary, the court road and the waterfall: `art-styles/`, `art-pixel-hd/`, `engine-choice/`, `pipeline-3d/` (superseded by `kit/`), `survive-review/`, `training-grounds/`, `turret-3d/`, `warband-art/`, `well-3d/`. Older notes still name them. Bring one back with `git checkout 82cf2602 -- <path>`. `spell-vfx/` went earlier (`docs/archive/spell-vfx-gallery.md`). Published pages and their ratings are untouched. why: code/2026-12-30-old-tools-and-paintings-leave-the-repo
