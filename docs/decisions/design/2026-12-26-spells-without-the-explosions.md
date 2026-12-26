---
status: accepted
date: 2026-12-26
topic: Sound
---
# Each element's spells sound like what they are, without a shared explosion

**Decision.** Until now every ring of magic but Life's, Cold's, Lightning's and Arcane's opened with one and the same explosion, and so did every fireball and rock as it landed. Now a recording of its own plays for:

- **Rings** of Fire, Earth, Water, Shield, Sigil, Cold, Lightning, Arcane and Ice: flame flaring, ground cracking, a sheet of water, a shield shoved forward, a brittle snap, ice splitting, a snap of current, a cloth whip, and thrown water breaking into chunks of ice. Fire and Ice have a fuller one from two runes.
- **Held spells:** the flamethrower, the water jet, the stream of ice, and fire with sparks in it. Each catches, runs and dies down.
- **The fireball and the thrown rock:** gathering, ready, thrown, in flight, landing, and the blow on whoever they hit.
- **Fire, Earth and Water** cast on yourself or set down at a distance; a teleport; bodies and ground on fire; and rain.

The user picked the new version over today's on all five films of the game, played both ways (2026-12-26). The ring of Ice came later the same day, on a film of its own: "its better". Astra made the sounds and set their levels by ear on those films.

**Why.** Elements were told apart by a thin layer over a shared boom, whoosh and thump, so everything read as an explosion. A partner's spell should be readable by ear: what it is made of comes first.

**Trade-off.** A recording can't be stretched as far as a made sound, so more runes change a spell less than before: a little louder and a little lower. Only the rings of Fire and Ice have a bigger recording. The low thump under four and five runes is gone from these.

**Mixes.** Only fire with Lightning, and the fireball, were on the films as mixes. In the others the leading element plays its recording and the rest play theirs under it, quieter. A Steam ring or spray is such a mix, of Water and Fire. The user hasn't judged those yet.

**Not done.** Walls, bursts from a weapon, how a rock with Cold, Lightning, Arcane or Life leading it lands, Life's spells, what Sigil and Shield set down, and all of Cold's, Lightning's and Arcane's spells but the ring sound as before.

This replaces the thrown rock's landing of [the same morning](2026-12-26-rune-keys-and-first-spells-remade.md) and the Rock's ready tap of [the full charge](2026-12-22-full-charge-latch.md).

**How.** `game/packages/client/src/audio/spell-clips.ts` says which cast plays what and how loud; the recipes ask it first. An element kit under trial in the Sound Lab still plays instead, so the Lab's ring of Cold, Lightning or Arcane is the kit's older one.
