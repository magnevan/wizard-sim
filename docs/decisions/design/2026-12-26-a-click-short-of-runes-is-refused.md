---
status: accepted
date: 2026-12-26
topic: Spell grammar and elements
---
# A click short of runes is refused, not remembered

**Decision.** Click a cast while an element in the queue has no rune, and nothing happens but the usual refusal: the dull sound and a red flash on that element's cap. The queue stays, and you click again when you have the rune. A beam, a spray, a stream, an arc or a charged rock still waits while you hold Force, and goes where you aim when the rune comes; let go, or press another cast, and it is forgotten.

An Arcane burst or ring starts to charge only when it has its runes. Held short of them it gives the refusal and stays at nothing, then charges from the moment the rune comes. Let go before that and nothing goes off. Every other spell with a wind-up (rocks and heal-stones too) starts it only once it has its runes and has begun to cast.

**Why.** The user: "if you don't have enough runes to cast a spell, but you click to cast it. It just autocasts after when you have enough runes at whatever new location you're aiming", and "with the arcane spells with windup you can start the windup before you have the runes, which we shouldn't do."

**Why holding still waits.** A held button says you want the spell now and wherever you point, and those spells follow the aim anyway. A turret is placed on release, and a Blink would move you long after the press, so both count as clicks.

**No grace for a click a moment early** (Claude's call). A short wait would still land it where the cursor has moved to, and the key's icon already shows when the rune is ready.

**During a charge** the runes are already set aside, so they can't be lost. Esc gives them back and ends it, a stun starts it over, and queueing an element you have no rune of holds it where it is until that rune comes.

**Unchanged.** A click during another cast or its recovery still waits its turn (`RHYTHM.castBuffer`); if the runes are short when its turn comes, it is refused then.
