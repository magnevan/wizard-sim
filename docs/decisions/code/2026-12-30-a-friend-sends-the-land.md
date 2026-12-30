---
status: accepted
date: 2026-12-30
topic: Netcode
---
# A friend sends the land that the page no longer has

**Context.** The page drops a dealt land once a later batch replaces it. A host who goes on with a journey there has a copy ([a journey is kept by name](2026-12-30-a-journey-is-kept-by-name.md)), a friend who wasn't there hasn't, and a match needs the same land on every page.

**Decision.** A page in a room that can get a land neither from the page nor from its own copies asks the others in the room, the host first (`client/src/land-share.ts`, asked by `lands.ts` between its two tries). The land comes gzipped, 0.1 to 1.3 MB, in parts of 8000 bytes, twelve at a time. The data channel is unordered and may lose messages, so whoever asks says which parts it wants and asks again once 0.7 s have gone by without one. With nothing at all for 8 s it asks the next one. While parts keep coming nothing is asked for twice, so that a slow line isn't filled with doubles. Lands go only to people in the room, and what arrives must unpack to a land with the id that was asked for, within a size.

**Which copy a match goes on writing.** Each player's journey has its own id in their browser. Every match gets a new name (`StartMsg.journey`, `Welcome.journey`), sent with the name of the match it goes on from and how far that one had come. Each page keeps the name and the tick with its copy (`Journey.shared`, `sharedAt`). A page writes over its copy only if that is of this match, or of the one before it and no more than two minutes further than where the others go on from. A copy that somebody has gone on with alone for longer than that (`Journey.alone`) is left as it is; less doesn't count, since whoever leaves an evening last nearly always looks round a little. In every other case the match's journey goes next to it.

**Rejected.**
- One name for a journey for good: whoever had gone further with somebody else lost that to the next match that came from an older copy.
- The host sends the land to everybody at the start: most have it from the page already, and the match would wait for the slowest line.
- A reliable channel of its own: a second connection to keep alive for something that is seldom needed.

**Consequences.** A land from a friend is trusted as far as its shape goes, as their moves are. A friend who has to ask joins a few seconds later. If today's rules can't play a journey's land at all, only Continue alone finds another land for it; the lobby's match doesn't start.
