---
status: accepted
date: 2026-12-26
topic: Sim and determinism
supersedes: code/2026-12-21-route-progression
---
# The route's unlocks are the party's pools alone; the Sigil flag now only marks free play

**Context.** [All of Sigil works from the start](../design/2026-12-26-all-of-sigil-from-the-start.md), so nothing has to refuse its other casts.

**Decision.** A campaign area has a party (`world.ts` `Party`), whose pools are the seats' `runeMax`; `route.ts` holds what each stop gives (`grantRoute`). `Party.sigilFull` is now `Party.free`: it refuses nothing, and says the party was given everything at once. Two things read it: a save in free play keeps its pools (`saves.ts` `onRoute`), and the rune panel shows without waiting to be asked for (`yard-lesson.ts` `markAsked`). The "All of Sigil" cheat is gone. In the one world the yard is laid out as a wizard comes near, its bodies don't count as the battery's enemies (`encounter.ts` `remaining`), and `Mode.sheltered` keeps anyone in it from being downed while the battery's fight runs.

**Why.** The byte keeps its place in the world's layout, so only runs that cast the opened spells get new hashes (the mode trails `yard` and `battery-lesson`, whose bots do).

**Letting go.** Sigil twice with no Binding free, away from any creation, took back only devices and the weapon. Motes never run out and Haste holds for 12 s, so with the route's one Binding a new player could be left without a blade. `recallOldest` (`structures.ts`) now goes on to your motes, then an aura you gave.

**Rejected.** A per-seat unlock mask: the party unlocks together. Dropping the byte: free play would have to be guessed from the size of the pools.

**Consequences.** The cheats after the removed ones have new numbers on the wire, so two players need the same build, as they already do. A free play save from before this counts as an ordinary one and goes down to the route's sizes.
