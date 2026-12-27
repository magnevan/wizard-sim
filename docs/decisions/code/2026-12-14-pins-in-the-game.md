---
status: accepted
date: 2026-12-14
topic: Content pipeline
---
# Review pins in the game are the map editor's pins, and Go starts the room at a point

**Since 2026-12-27** the game has no pins panel: F9 is the report ([record](../design/2026-12-27-one-way-to-report.md)). The map editor's pins and `here:` starts below still hold.

**Context.** The user asked (2026-12-14) to press a button while walking a place, leave a note at the current view, and read and answer review agents' notes the same way. The map editor already has pins: notes anchored to a scene, with a thread, an author and a status, kept in `tools/kit/scenes/<scene>.pins.json` by its server, and `tools/map-editor/hook.mjs` brings new ones into Claude's next prompt. Agents add them with `cli.mjs`.

**Decision.**
- **F9 in the game** opens `client/src/pins.ts` (loaded on first use, `PinsSlot` in `lazy-panels.ts`). Enter pins the note at the middle of the local party: `anchor` holds the scene corners (`x`, `y`, so the editor shows it) and the sim point (`sim`), and `shot` a JPEG of the 3D view (at most 1280 px wide), which the server writes to `tools/kit/scenes/shots/<scene>/<pin id>.jpg` (`GET /__map/pin-shot`). The panel lists the room's pins nearest first with their pictures and threads, a reply box, **Go** and **Resolve** (outcome `scene`); while it's open each pin stands in the view as a flag coloured by author.
- **The game keeps running** with the panel open, so the user can walk from pin to pin, **except while a box has the focus in single player** (2026-12-23, the user's ask): notes written while the world moved on got pictures of the wrong moment. The picture is taken when the box takes the focus. Online it runs on. Keys go to the panel only while one of its boxes has the focus; `PinsSlot` catches them at the window before the game and the menu, and hands Enter and Esc to the panel (a box's own listener never sees them).
- **A user's reply makes the pin unseen again** (`store.ts`), so the hook brings it back to Claude with the reply. The hook also names each pin's author and its picture's path.
- **Go** starts the room again with the party standing at the pin: the checkpoint `here:<x>,<y>` (`hereCheckpoint` in `sim/src/arrive.ts`), which places the four seats in a square round the point on the nearest open floor. It travels like `arrive:` (see [arriving by gate](2026-12-14-arrive-by-gate.md)), so it works online and in the URL: `?at=here:x,y`.

**Why.** One store means one list: a pin from the game, the editor or an agent shows in all three, and Claude's existing hook and `cli.mjs` work on it unchanged. A point checkpoint reuses a path every peer already shares, where moving bodies from the client would desync a rollback session.

**Rejected.**
- **A new feedback store or an artifact db.** It would split feedback from the map it is about, and the hook and `cli.mjs` would need a second source.
- **Pausing the game the whole time the panel is open,** as the F8 report box does: you couldn't walk to the next pin with its flag in view.
- **Moving the party in place for Go** (writing the bodies' positions): it isn't an input, so online peers would disagree, and it skips the room's own start-up.

**Consequences.** Pins need the dev server (`npm run dev`, which hosts the map editor's server); on the public build the panel says so. Pins belong to a kit scene, so rooms made from LDtk (the yard, the battery) have none. Pictures are about 150 KB each. *Since 2026-12-21 the pins and pictures are not in git* ([record](2026-12-21-pins-out-of-git.md)).

**Record.** [Building out the map](../../explorations/2026-12-14-building-out-the-map.md).
