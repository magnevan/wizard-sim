---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# Items are a pool of their own, and each page tells the match what its player owns

Replaces the trial, whose three items were bits of the cheat flags.

**Decision.** `w.items` (`Items` in `world.ts`, the rules in `worn.ts`) holds what each seat owns, wears and has used up. The mode of the wilds' roads makes it and lists it in its `pools`; in every other room it is null. What a player owns outlives the match, so their browser keeps it (`items-store.ts`), and tells a match as they come in, in their input: a camp press (`CAMP_SAY.owns`) whose aim is one 32-bit word. Just before it, a second word (`CARRY_WORD`) says which things to use once they carry. The word of what they own replaces what the seat really owned, since whoever sat there before may have been somebody else. `told` counts the words, so the page knows when its own was taken; until then it keeps nothing. What the Tools panel lends lies beside what is owned (`OWNS.lent`). The same way, `CAMP_SAY.wear` names an item in the aim's place. The perfect versions' luck comes from the land's id, not from the match's random numbers.

**Why.** Inputs are all that enters the sim, so every page of a match, a rollback and a rejoin agree without a new message. The word fits the nine bytes an input has. With the pool null elsewhere, no recorded hash of another room changes. A land's id gives the same answer to everybody, and playing it again doesn't roll again.

**Rejected.**
- Sending what is owned as the match starts: a second path beside the inputs, and one more for whoever joins later.
- Longer inputs: every packet pays for something said once.
- Keeping what a page sees at once: a step can still be rolled back, so the store waits until it has stood for a while.

**Consequences.** Nothing checks what a page says it owns: a player can edit their own browser's storage. That is fine among friends. All sixteen things a camp press can say are now used. The word of what is owned has two bits left: ten items, what is worn and the rod. The things to use once have their own, with room for sixteen, but `w.items.once` holds four, since what the Tools panel lends lies over them. An eleventh item fits, a twelfth needs another word. A reload in the middle of a match loses at most the last second's gain, and lights the crown again. A turret's shots don't use up a jewel. The F1 help and the Tune panel show a Blink's usual cost, also in the boots.
