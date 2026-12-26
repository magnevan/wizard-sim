---
status: accepted
date: 2026-12-26
topic: Balance and tuning
---
# A beam or spray let go early gives runes back

**Decision.** Let go of a held spell (beam, spray, shard stream, Lightning arc) inside its free 2.5 s and the share of that time you didn't use comes back in runes, to the pools that paid. A tap still spends a quarter (`RHYTHM.channelLeast`), and one let go in its wind-up, before anything left the hands, costs nothing. Past 2.5 s nothing comes back, and upkeep runs as before.

**Why.** The user, after playing: "We made it so that canceling some effects early (I think arcane charge) gives you a rune refund. I thought we had this for beams, spray channels too, but it doesn't look like it when I test". It had never been built: the refund of [Arcane's casts](../code/2026-12-21-arcane-casts.md) covers charged casts only.

**Why a quarter and not half**, as a tapped charge costs: a held spell's damage grows evenly from nothing with time, so the fair price is the time used. The quarter is there because the first tick already lands something whole, a beam's carried burst or an arc's zap, and tapping would buy those for nothing.

**Not refunded.** A stun or a knockdown that breaks the spell, as with a wind-up; a fixture's stream (the battery's defences), whose pool is tuned for its fight; a turret's.

**Watch in play.** What a spray does to the ground happens on its first tick, whole: a tap of Water puts out the fire under it, a tap of Cold lays its patch of ice on the harbor's water, now for a quarter of a rune instead of one. If crossing the ice gets too cheap, `channelLeast` is the knob.
