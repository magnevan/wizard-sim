---
status: accepted
date: 2026-12-26
topic: Sound
---
# Goblins have voices of their own, and call out as they charge

**Decision.** Two rounds of sounds the user heard on films of the game and approved.

- **Goblins, brutes, shield goblins and archers** each have their own wind-up, swing, hit and death, and a brute his own heavy step, in place of the growls, swishes and punches they all shared. The user picked the new set over today's in a side-by-side film.
- **Charge cries.** An enemy calls out as it comes through a portal: six goblin cries and two of the brute's. The first one out always does, then only one now and then, never the same cry twice running, each at its own pitch, and in a rush a second voice sometimes answers. A brute is heard over the goblins with him.
- **Goblin casters** are heard as they begin a spell, in its element. When it is meant for you, it counts as a warning, so a crowd can't drown it.
- **Goblin glass** knocks when it is hit, bursts, and rings softly as it goes up.
- **The lighthouse's source going dark** climbs, blows and falls away as glass.
- **Earth striking the court's loose ring** knocks like rock on heavy bronze, three times, each different. The last is quieter, since the ring's landing follows it. It replaces the ordinary landing of the spell there.
- **The main gate** groans open with a gust behind it, **the cold store's doors** swing shut, **waves** wash in over the quay and the lighthouse's rock, **the west road's lamps** go out one by one, and **the soldiers** are heard running in to help at the last fight.

**Why.** The cries are the user's idea (2026-12-25): "Enemies have charge sounds, and whatever enemies comes through the portal play their charge sounds", with a cooldown and "some smart mixin of sounds to give variation". The two that had been refused twice, the dark crystal and the struck ring, were made again from his words about them. He said yes to each without notes on 2026-12-26.

**Trade-off.** Waves are heard only while you stand where the sea reaches, and at most once per wave: they come every few seconds and mustn't tire.

**Not changed yet.** Rope goblins, fire imps, the dead and the sun cult keep the sounds they had until the user has heard theirs. The dead and the cult borrow the goblins' and brute's, so for now they change with them.

**How.** `enemy-voices.ts` has each kind's clips and levels, `cries.ts` says who calls out and when, `set-pieces.ts` watches the places; all in `game/packages/client/src/audio/`. Sources in `game/content/audio/README.md`. Follows [the second round](2026-12-25-portals-rip-and-letters-rustle.md).
