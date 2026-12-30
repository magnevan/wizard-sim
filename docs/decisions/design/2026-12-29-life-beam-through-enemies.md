---
status: accepted
date: 2026-12-29
topic: Spell grammar and elements
fights: [spells]
---
# A Life beam goes through enemies to the friend behind them

**Decision.** A wizard's Life beam (plain Life, held Force) passes through enemies as if they weren't there and heals the first friend in its line. The enemies it passes are not healed. Rock and the other side's barriers still stop it, and so does a friend standing in front. The same goes for the beam of a healing turret. A goblin's mending beam is unchanged: it stops at whoever steps into it, so a wizard can still cut it off with their body.

**Why.** Magne, 2026-12-29, after an evening of co-op: "The beam is quite a tricky tool to heal with, since a player who needs healing is often surrounded. The simple change would be that it's just an arc or something, though it does trivialize the healing a bit too". Of three ways offered (through enemies, bending to a friend, an arc) he picked this one to try: "yeah, we can try the penetrating version". You still have to aim and find a line without a wall or another friend in it, but a crowd no longer blocks you.

**What it costs.** The Life beam no longer heals an enemy you hit by mistake, so it is the one heal that can't go wrong that way; rings, sprays, springs and stones still heal whoever they touch.

**Rejected.**
- Healing the enemies it passes as well: a heal through a crowd would mend the crowd that is killing your friend. This was Claude's choice, not asked of Magne.
- A beam that bends to a friend near the cursor, and an arc: not tried. Both take the aiming away; an arc would need to heal less.

**Record.** `channelTick` in `game/packages/sim/src/effects.ts`; tests in `game/packages/sim/test/casting.test.ts`.
