---
status: accepted
date: 2026-12-02
topic: Spell grammar and elements
---
# Ice outranks Arcane: Arcane + Ice is a stream of bursting shards, not an Ice beam

**Decision.** The form order is Shield / Sigil > Life > Earth > **Ice > Arcane** > Lightning > the sprays, everywhere: in spells, and in the lead element of Sigil and Shield casts. A spell with both an Ice and an Arcane takes Ice's form and carries Arcane as payload (Burst: each shard bursts where it hits). So there is no Ice beam, nova or blast. Their places go to the Shard stream, Ice ring and Caltrops, and the Arcane burst becomes the Ice burst. With Sigil, the Arcane wand becomes the Ice bow, and the Arcane turret, orbitals and glyph become Ice ones. With Shield, the Prism becomes the Spike kite, and Arcane blink becomes Ice blink. 294 (queue, cast) pairs move under both rule sets C and D. The cell and spell counts don't change, and there are still 0 inert additions.

**Why.** The user: "Agree, lets swap it everywhere. The ramifications seem to be mostly for spells we haven't touched yet with new effects, and the ice and earth both being matter and being closer together makes sense to me." Rule set D makes Ice matter like stone, so "matter carries magic" (Earth > Ice > Arcane) is one rule instead of a special case. It also ends the overlap between two held ice-damage channels (the Ice beam and the stream). It gives Arcane a new verb on Ice: bursting shards, rings and caltrops. And it avoids an Ice beam effect that would either read as an ice sword (the Frost beam's nine critic rounds) or become a second Frost beam.

**Rejected.** Swapping it for spells only and keeping Arcane's lead in weapons, guards and devices (an exception to remember). Drawing the Ice beam as a line of shards (the look only). Letting whichever of the two has more runes lead (it breaks the presence rule every other element follows).

**Costs accepted.** Instant-hit Ice damage goes. Any guard with an Ice in it loses the Prism (the only guard that blocks beams). The stream's counters change, because walls and guards stop it shard by shard. An Arcane + Ice stream pays upkeep from three pools. Each shard's burst is already a share: a shard's scale is the channel's damage split across its shards, so the splash adds up to 0.4 of the stream's damage a second (`effects.ts`).

**Record.** [Ice rework, revisited 2026-12-02](../../explorations/2026-11-22-ice-rework.md#revisited-2026-12-02-ice-above-arcane-before-the-ice-beam-is-drawn). Code: `PRIORITY` in `tools/spell-atlas/rules-c.js`, `rules-d.js` and `game/packages/sim/src/elements.ts`.
