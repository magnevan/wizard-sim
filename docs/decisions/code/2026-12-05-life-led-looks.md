---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Life-led spells draw in Life's look, wearing their extras' colours

**Context.** The user, 2026-12-05, on the Life-led spells: "For life it should work similarly to the healing spring, accent colors in the effect to indicate that it gives resistance." Life's effects claimed only a heal of Life alone, so every lent shape (Water, Fire or Cold's spray, Lightning's arc, Earth's rock and line, Ice's shards) and every ring or palm with an extra fell to the flat stand-ins.

**Decision.** A heal Life leads draws in Life's own look, in the shape the other element lends it, and a share of its motes and leaves (the extras' runes over all its runes; up to two extras on a channel or a missile, four on a ring) take the extras' colours (`life.ts` EXTRA_COL), as the spring's blades do:
- **The Healing ring and palm**: Life's own, any heal Life leads.
- **The Healing spray**: the Life beam's river fanned to the spray's teardrop (`uBE.z`, its half-angle), with a green-gold mist for a bed and no cords.
- **The Life arc**: a carried arc look (`arc-life.ts`, like the Flame and Frost arcs): Lightning's bolt shader recoloured green-gold, pollen drifting off the path. Lightning reads a Life arc from the caster's spell, not the zap's look, and keeps it down the chain.
- **The healing missile and shards**: a seed of light shedding pollen and leaves; the missile's wind-up is the seed growing at the staff; where either lands, the Healing ring plays at its burst's radius.
- **The Healing tremor**: small Healing rings sprouting one after another along Earth's line. Bursts are now cut back on a rewind by their cast tick, since a sprout is drawn after it.

**Rejected.** The lender's own look with green accents (a water spray tinted green): the rules make Life the leader of these spells, so Life's look leads and the others are the accents. One generic effect for every lent shape: each shape keeps the sim's geometry, so a channel, a bolt, a missile and a line each needed their own carrier.
