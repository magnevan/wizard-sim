---
status: accepted
date: 2026-12-30
topic: Spell grammar and elements
fights: [spells, runes]
fights-line: Shift + Space held turns the weather over the whole fight
---
# Held Shift + Space turns the weather over the fight

**Decision.** With a Sigil and other runes queued, holding Shift + Space for 2 seconds, standing still, turns the weather for 30 seconds. It touches everyone in the fight, friend and foe: the party, soldiers beside you, and enemies who have noticed you, within 40 u of the caster. Sleeping camps, villagers and animals are left alone. It costs its runes, and the Sigil stays bound until it ends, as an aura's does; a click on its ring ends it early. A tap is Self, so the same runes make the aura; without a Sigil Shift + Space is Self at once. Numbers: `WEATHER` in `game/packages/sim/src/config.ts`.

| Runes | Weather | What it does |
|---|---|---|
| Water | Rain | keeps everyone wet, dampens burns and burning floors |
| Cold | The Stillness | slows the whole game's time |
| Fire | Drought | dries everyone; a burning body passes part of its fire on by touch |
| Lightning | Storm | bolts, some drawn to a body, most at random |
| Earth | Rockfall | rocks, the same way; they usually knock down |
| Life | Bloom | everyone heals slowly, the fallen too |
| Ice | Hail | small steady damage that can't be dodged; wards work |
| Steam | Fog | the air is clear a few steps round you; past that nobody sees anybody: not they you, nor you them |
| Arcane | Clear sky | weakens every weather, and wears down held magic |

- **Mixes.** Earth carries the other runes on its rocks (Earth + Fire: meteors). Arcane gathers the weather: half the reach, and stronger; in the Stillness it gives the party's runes their speed back instead. Everything else happens side by side.
- **When weathers meet** they stack, each with its own caster's Sigil and its own 30 seconds. Opposites cancel rune for rune as the later one is cast, and a weather counts for the share of its time that is left. Each Arcane of a clear sky takes two runes, shared over all the weathers there are.
- Only a queue with a Sigil makes weather, and none with Shield; there is none under a roof.

**Why.** The user, on who it touches: "it’ll basically be limited to people in combat with you, not hitting people across the map". On Cold: "I think slow should slow down everything. Regen, spells ticking etc. it increases players time to think, without a direct mechanical advantage", and global for now, "because you’re not really meant to fight in separate battles". On the Sigil, after playing: "Maybe we should make these spells need sigil ... it’s a little weird that they bind sigil without using it". On hail: "just steady damage", where "wards still work". On falling things: "it’s important that it at least looks like stuff is falling more randomly". On stacking: "it's hard for like a weak wizard to like overpower something a strong wizard does ... let weather stack, but then, certain weathers would cancel each other proportionally to their strength"; "Arcane could be extra effective"; "a storm that has run for half its duration is proportionally easier to cancel". On fog, after playing the first version, in which only enemies were blinded: "clear fog around you, and then rapidly rising density where thing become invisible beyond it. And then vision actually works like that, so enemies don’t know where you are unless you’re close, and you can’t see them either".

**Trade-off.** One more hold on Space with Shift, and one more rune to queue for every weather. An aura under Shift + Space goes off on letting go, not on the press; plain Space is as fast as ever.

**Rejected.**
- A Sigil bound without being queued (the first version): it took something the player hadn't cast.
- One weather at a time (the outline of November): one rune from anybody would throw out a strong wizard's weather.
- Its runes locked until it ends: it would take Fire from the player who just made the fight about Fire.
- Runes for a longer weather: they make it stronger instead, as with Fire patches and springs.
- Hail that stops short of killing: felt unintuitive to the user.

**Least sure.** Drought ("I’m not really sure about drought ... but we could try it"), and whether hail is too strong.

**Record.** [The idea](../../ideas/world-spells.md); how the sim slows: [the Stillness skips steps](../code/2026-12-30-the-stillness-skips-steps.md); how it is drawn: [weather is one sheet](../code/2026-12-30-weather-is-one-sheet.md).
