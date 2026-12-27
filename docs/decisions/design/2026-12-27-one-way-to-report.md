---
status: accepted
date: 2026-12-27
topic: Menus, UI and onboarding
---
# F9 reports a problem, everywhere, and nothing else does

**Context.** On the public page F9 and F8 both opened the report box. On a local copy F8 did, and F9 opened the review pins, a second box for notes with a picture, kept on that machine. Magne, 2026-12-27: "I'm not sure why there's both f8 and f9 reporting, we should just make it one thing".

**Decision.** F9 opens the report box in every room, on the public page and on a local copy: the note, the picture and the recording of the match go to the [reports inbox](../../../tools/reports-inbox/README.md). F8 does nothing. The game's pins panel is gone. A report's text now says where you stood (online your own wizard, on one machine the middle of the party) and gives the address that starts the room there (`?at=here:x,y`), which is what a pin had and a report lacked.

**What stays.** The map editor keeps its own pins (its N key), its server, `cli.mjs` and the hook that brings new pins into Claude's next prompt. The pins made in the game before are in the same files, so they are all still in the editor, each with a link to its picture.

**What it costs.** Notes no longer show as flags while you walk, and a reply can't be read in the game. A report from a local copy needs the internet; with none, the notice offers Try again and Save a copy. In a generated land the address works only while that land's file is about, and the public game drops its lands at each publish. Nothing brings a new report into Claude's prompt by itself: somebody has to look in the folder.

**Replaces** the F9 part of [review pins in the game](../code/2026-12-14-pins-in-the-game.md).
