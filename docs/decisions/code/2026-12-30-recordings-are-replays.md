---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# A shared fight is its inputs played again, on a small page of its own

**Context.** Fights were shown to the user as MP4 clips. They asked for something like the challenge replays instead, that opens on a phone and loads faster than the game. The game's first visit to the fights room downloads 45 MB in 1,379 files.

**Decision.** `npm run recording` makes a page (`packages/client/recording.html`, `src/recording/`) from match logs (`match-log.ts`) and writes a folder to publish as an artifact. The page steps the real sim and draws it with the game's own characters, effects and HUD, on a plain field with stones where the room has walls. The first fight's page is 7 MB.

- **It carries its own build.** A log replays only on the rules it was played with, so the page is frozen with them. The script plays each log first and says so if its hashes part. A clip names the game it was played on as a report does (`commit`, and `sim`, the fingerprint of the rules).
- **Only what the fight uses.** A fight always goes the same way, so the script goes through it once, notes which pictures reach the graphics card and which materials compile, and leaves the rest of the pictures blank. The page compiles just those materials before it starts. What makes its shaders only as it is cast (the fluid flames) is found in a second pass, and those moments are drawn once before the fight is shown. Anything missed compiles when it shows.
- **Any moment can be gone to.** `tape.ts` plays the fight through as it loads (about a second), keeping a snapshot every second. Going somewhere restores the one at least 90 ticks before and steps from there with the view told, so what was in the air is there.
- **Models and pictures come in one file**, `pack.json`. The artifact host refuses `.glb` files to some viewers, and one file can show how much has come.
- **The landscape is a button.** `land-stage.ts` puts the game's own `View3D` of the room in the field's place, with what the room needs in files of its own (`--land`, `land-1.json` …, some 25 MB), fetched only when it is asked for.
- **Clips that stay on the phone are kept by a page of our own**, `public/clips/` on the game's site, made to be put on a home screen. An artifact can't do it: it runs in a frame of another site, whose storage WebKit drops when the app quits, and it may not have a service worker. A home screen app's own site is let off WebKit's seven-day clearing (webkit.org/tracking-prevention). `--clip` writes a clip as a list of paths and hashes, and each file once under its hash. They lie on the repository's `clips` branch, and the page's worker (`sw.js`) builds the clip's page from them, so two clips share everything but their inputs, a deploy never breaks an old one, and a clip shows without one. All of it is public.
- **A link picks the fights to watch** (the user asked for one with only the relevant clips). It names them itself, `clips/#<clip>.<n>,<clip>`, so it works the moment the clips are on the branch, while GitHub hands out a changed list up to five minutes late. Each clip's page then offers those fights in its dropdown; one of another clip is that clip's page, opened with the same link, because each has its own build (`src/recording/picked.ts`). A clip made before that can't be picked from (no `links` in its JSON). iOS opens no link in a home screen app, only in the browser, so `npm run clips -- share` also lists the picked fights by title at the top of the page (`shares.json`), where they are found from the home screen.
- **The runes and the players.** The painted HUD shows under a recording as in the game, across the whole width on a phone held upright. In co-op, a key for each wizard follows them: camera, runes, spells on the timeline.
- **One fight out of a report** (the user asked for a fight from a co-op evening). A report holds half an hour. `npm run report -- <report> --cut <from>-<to>=<file>` replays up to the fight, takes a snapshot there and writes the ticks after it as a leg of their own (`match-replay.ts` `cutLeg`), or stops if this build doesn't play them the same. A generated land isn't in the build, so its file is packed too (`--lands`): the page needs its room to play the fight at all. A report from before this page existed needs the page laid over the commit it was played on: `src/recording/`, `recording.html`, the two scripts and the few hooks they use in the view.
- **The branch stays small by rule** (the user asked for organization and pruning): each clip has a topic and goes after 30 days unless it is kept; over 200 MB the oldest go first (`clips-rules.mjs`). It is one commit, written anew at each change, because a deleted file would stay in a history; a push is refused if somebody else's came in between, and made again on theirs. `npm run clips` is the only way in. Clones leave the branch out of their fetches (`tools/disk-tidy.mjs`).

**Rejected.**
- *Clips in the game's own build:* each would need a pull request and a deploy, and would stay in main's history.
- *A link to the public game that loads a log:* the whole game's download, and wrong at the next change to the rules.
- *The room's own scene from the start:* it is most of the 45 MB and of the shaders.
- *Video:* a fixed camera and speed. MP4 clips stay right for comparing looks, or for what isn't a fight.
