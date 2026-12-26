---
status: accepted
date: 2026-12-21
topic: Spell grammar and elements
---
# A refused Shield or Sigil fails the way any other element does

**Decision.** A Shield cast without the Concentration (a blink included), and a Sigil press or cast without a free Binding, give the same answer as an ordinary element that's refused (a fifth Lightning from a pool of four): the dull "dry" sound and the red flash on that element's HUD cap. Nothing is drawn in the world.

**Why.** Magne on the gold pane and violet smoke that shipped first: "We have some concept of this already if you lack other elements. Not sure why shield and sigil needs a very different behavior". The pane also misled: a failed blink showed a barrier breaking.

**Rejected.** A fizzle shaped like the spell you tried (a ghost of you that snaps back for a blink): one more thing to learn for a moment the game already has an answer to.

**Not the same.** An ordinary element whose rune is only missing for now queues as a blinking ghost, and the cast waits for it to refill (since 2026-12-26 it goes [with one rune of each](2026-12-26-cast-with-the-runes-you-have.md), and [a click short of that is refused](2026-12-26-a-click-short-of-runes-is-refused.md)). A Shield or Sigil doesn't wait; that would be a rules change, not a look.

**Record.** The refusals are the sim's `dry` events (`cast.ts`), read by the sound (`audio/director.ts`) and the HUD (`hud-core.ts` `dryAt`, `painted-hud.ts`). The other cues stay: [code/2026-12-21-cast-cues](../code/2026-12-21-cast-cues.md).
