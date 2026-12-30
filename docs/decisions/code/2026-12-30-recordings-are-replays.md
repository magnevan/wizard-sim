---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# A shared fight is its inputs played again, on a small page of its own

**Context.** Fights were shown to the user as MP4 clips. They asked for something like the challenge replays instead, that opens on a phone and loads faster than the game. The game's first visit to the fights room downloads 45 MB in 1,379 files.

**Decision.** `npm run recording` makes a page (`packages/client/recording.html`, `src/recording/`) from match logs (`match-log.ts`) and writes a folder to publish as an artifact. The page steps the real sim and draws it with the game's own characters, effects and HUD over the wizard, on a plain field with stones where the room has walls. The first fight's page is 7 MB.

- **It carries its own build.** A log replays only on the rules it was played with, so the page is frozen with them. The script plays each log first and says so if its hashes part.
- **Only what the fight uses.** A fight always goes the same way, so the script goes through it once, notes which pictures reach the graphics card and which materials compile, and leaves the rest of the pictures blank. The page compiles just those materials before it starts. What makes its shaders only as it is cast (the fluid flames) is found in a second pass, and those moments are drawn once before the fight is shown. Anything missed compiles when it shows.
- **Any moment can be gone to.** `tape.ts` plays the fight through as it loads (about a second), keeping a snapshot every second. Going somewhere restores the one at least 90 ticks before and steps from there with the view told, so what was in the air is there.
- **It has the game's sound**, from the same director. The script notes which clips the fight would play and packs every take of those as FLAC, which phones that can't read Ogg Vorbis can read. Browsers play nothing before the first tap.
- **Models and pictures come in one file**, `pack.json`. The artifact host refuses `.glb` files to some viewers, and one file can show how much has come.

**Rejected.**
- *A link to the public game that loads a log:* the whole game's download, and wrong at the next change to the rules.
- *The room's own scene from the start:* it is most of the 45 MB and of the shaders.
- *Video:* a fixed camera and speed. MP4 clips stay right for comparing looks, or for what isn't a fight.
