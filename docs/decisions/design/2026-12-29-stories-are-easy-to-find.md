---
status: accepted
date: 2026-12-29
topic: Menus, UI and onboarding
---
# The finished stories are in the menu, and random lands tell them often

**Decision.** The scenario list has a third group, Stories, between The game and Tests, on the start page, in the Esc menu and in the lobby: one row for each finished story of the wide lands. A row goes to another land that tells it each time. "A wide land nobody has walked" is a land of a finished story two times in three, each story as likely as the next, and never the story of the land the party has just come from.

**Why.** The user asked where to go for the scenarios with a story, and whether they can be random too or are "only accessible with a link". They were links only, in practice: of the seven wide lands on the public page one told a finished story. Asked if random lands should bring them up more often and the menu get a section for them: "Sure" (chat, 2026-12-29). Two in three is ours; the third is for lands with other troubles, so that a land isn't always a known story.

**How it works.** Every four hours four new lands are dealt for each finished story, on a machine of its own (`story-lands` in `.github/workflows/lands.yml`); until 2026-12-30 each publish did it ([why not any more](../code/2026-12-30-lands-dealt-on-a-schedule.md)). `lands/index.json` says which land tells what, read from its marker `tale-<trouble>`. The page picks (`landsFor` in `client/src/lands.ts`). If no land was dealt for a story, or it can't be loaded, its row goes to a land kept in git.

**Adding a finished story.**
1. Its trouble is in `TROUBLES` (`tools/wilds/land-story.mjs`), and its lands carry the marker `tale-<trouble>` (`TOLD` in `region-scene.mjs`).
2. Keep one good land that tells it: `game/kept-lands/<id>.json.gz`.
3. Add its line to `game/packages/client/src/land-stories.json`: `id` (small letters only, it is the address `#story.<id>`), `trouble`, `name`, `blurb` (one line of at most 80 letters that doesn't give the ending away) and `kept`.

That is all: the menu, the lobby, the dealing and the random pick read that file, and `lands.test.ts` checks the line. `npm run deal:lands -- --count 0 --wide 1 --story <trouble>` in `game/` shows whether the generator finds lands for it. Leave a story out until it plays from start to end.

**What it costs.** About 14 MB on the public page for each land, so some 55 MB a story; GitHub allows a page 1 GB. In the lobby a friend sees "A wide land nobody has walked" when the host has picked a story, since only the land's id is sent.

**Rejected.**
- Raising `often` in `TROUBLES` alone: a batch has six wide lands, so which stories turn up would still be luck.
- Several lands of each story kept in git: they would stop being new, and go stale as the stories change.
- Paintings on the stories' rows: those we have show how the story ends.
