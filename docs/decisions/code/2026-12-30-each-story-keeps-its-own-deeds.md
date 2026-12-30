---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# Each story keeps its own deeds, by name

**Context.** A journey that goes on has to find its land as it was left ([your wizard and a journey](../design/2026-12-30-a-wizard-and-a-journey.md)). What has happened on a land lies in some twenty pools of numbered slots, whose places change with nearly every story change, next to bodies, ticks and walls that mean nothing in another world.

**Decision.** A mode can say what of it is worth keeping: `Mode.deeds`, a list of `Deeds` (`sim/src/deeds.ts`), each with an `id`, a `keep` that gives a few numbers by name, and a `bring` that puts them into a world just made. Each story has its own beside the slots it reads: the road, the chief's chair, his barn and the hay in `trip.ts` and theirs, the people in `villagers.ts`, then the sledge, Vidar, the sun, the lake, the lamps, the furrow, the oath and the supper bell. Only what is settled is kept, so a story needs no more than a phase and a flag or two. A stop is kept by its id, never its number.

They reach the world as a sixth list in `PartyState.road`: each deed as the hash of its name (two numbers) and its value. A name nobody asks for is passed over, so a save from a newer or an older build comes in without a table of names that both sides must share. Going on to another land leaves the list behind.

**Nothing is kept while something is still on its way** (`Deeds.busy`, asked by `deedsBusy`): people talking to the party, who may be halfway through handing something over, or the burning hay, which can still be saved. Whoever sat down beaten and hasn't been left yet (the chief, the warlord, the Landlord) is kept by where they sit.

**Rejected.**
- Copying the pools: a save would break with the next slot added.
- One file that knows every story's slots: it would be forgotten whenever a story changes.

**Consequences.** A new story that says nothing here begins again after Continue. `sim/test/deeds.test.ts` goes over the kept land of every finished story, so one whose stops come back is noticed, but not a new flag of a story that isn't kept. Things that run from the tick at which they happened (the burnt load, the ox lying down) play once more in the first seconds.
