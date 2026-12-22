---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# Which caption shows is sim state, read off the world

**Context.** The first stage's spoken lines must be the same for every player and hold nobody, and none may show while the sergeant's maul is moving ([the design](../../explorations/2026-12-21-first-stage.md)).

**Decision.** `sim/src/talk.ts` keeps the line on screen, a short queue and when each was last asked for in `w.talk`, a pool only the opening has. Each tick it reads the drill's and the road's state and queues what has come due. A queued line has a time by which it must start. The words are in `sim/src/lines.ts`; the client only draws `captionNow(w)`.

**Why.** In state, a rollback and a late joiner see what everyone sees with no messages. Reading phases and positions, rather than events, means the drill's code needn't know about speech.

**Rejected.**
- A client-side queue fed by events: a late joiner gets none, and a rollback replays or loses them.
- Hiding the caption from the client by watching the sergeant: the line's time would run out unread.

**Consequences.** A new line is a row in `lines.ts` and a `say` call. Adding one changes the opening's state layout.
