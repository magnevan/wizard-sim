---
status: proposed
date: 2027-01-02
topic: Weapons and guards
fights: [shields]
fights-line: Trial, off: a raised Bulwark is paid with Concentration in place of breaking
---
# A shield for who stays and fights

**A trial, off by default** (`FRONT.pays`): "A sword of your runes, and a shield you hold up" in the fights room, alone or with New combat. The Bulwark only.

- **Carried, it does nothing**, not even by an element mixed into it, and doesn't slow you.
- **Raised (hold Space), it stops blows and shots whole** from the front and the sides. Your back stays open. For a blow it counts where the striker stands, since a slam's force comes from the spot it hits.
- **It costs Concentration**, half of what a ward would take. None comes back by itself meanwhile; a swing that lands gives 8, however many it hits. A Sweep gives none.
- **Behind it you have your hands and no spells.** Runes you queue wait, and the gestures are the weapon's. You walk at four fifths of your speed.
- **It falls when you run out**, as a ward does, and comes back once you have 30. With too little left it doesn't go up at all.
- **It has no parry.** Raising it over and over would stop everything for nothing.

- **It holds its ground.** A swing from behind a raised guard doesn't step up to whom it is meant for. The user, in the guard post: "Using the flame sword is a little awkward because the charge kinda messes up trying to hold a doorway" (chat, 2027-01-02). Lower it to chase.
- **It holds no Binding** as you carry it (`carriedGuard`). The user wants the slot free of them: "melee characters don't have to lose a binding, which would make them less flexible than casters" (the plan, 2027-01-01), and gave themselves one more by a cheat to play it.
- **You begin each go with it in hand**, and with a sword of Fire and Lightning (`FRONT.gear`, `takeGear` in `guards.ts`; the two trials with only the sword give that). Nothing wears them away, and Sigil or Shield twice on yourself leaves them. The user: "going to be a little awkward to have to conjure the weapons mid combat, since that's not the current design" (chat, 2027-01-02): weapons are to be found and carried. Runes on Weapon still make others, which last until the next go. The trials got new ids, since ratings are filed by them.

**Why.** The user: "How do you make a shield that makes it feasible to stay close, without making it just OP when combined with other styles of damage mitigation like kiting" (chat, 2027-01-01). They agreed to no casting behind it "as a starting point", and turned down a shield that falls while there is still enough for a Blink ("naaah").

**What the scripted wizard says.** Level `player`, New combat, 48 fights an arm (`dozen`, `crowd-open`, `brute-each-side`, `two-brutes`, `front-and-sides`, `both-sides`), health bars lost in a fight:

| | In front, only the sword | Running, with spells |
|---|---|---|
| Nothing | 1.84 ± 0.20 | 0.66 ± 0.08 |
| This shield | 1.18 ± 0.14 | 0.78 ± 0.08 |
| A plain ward | 1.13 ± 0.13 | 0.52 ± 0.07 |
| Both | 0.94 ± 0.12 | 0.61 ± 0.08 |

It helps who stays and not who runs, as meant, about as much as a ward does, and in front the two together do best. It is one scripted wizard, so it shows the direction, not the size. (At first it came out behind the ward, 1.42: the wizard kept it lowered a quarter of the time with an enemy beside it, which the user guessed from the numbers, and half of the harm came then.)

**Rejected.**
- Three quarters of a blow, a third of a shot and a slow walk, the first version: who stayed in front lost more than with no shield (2.41 against 1.93, 24 fights), as walking slowly meant more blows.
- A shield that wears out, as today's do: it broke in the first exchange and then was gone.
- Concentration for each enemy a swing hits: a crowd would pay for the whole shield.

**Costs.** One more thing that draws on Concentration, beside Blink and wards. Of the harm that is left, a quarter comes from behind, a third after it has fallen and most of the rest while walking away.

**Not built.** A raised shield about three steps wide, where arrows and piercing blows stop before they reach a friend and past which enemies can't squeeze. No runes in the shield, most likely: the user is considering to free the cast that conjures one ("I don't know if we need to infuse shields & talismans", chat, 2027-01-01).

**Record.** `SHIELD` in `game/packages/sim/src/config.ts`, `paidShield` and `behindShield` in `guards.ts`. Tests: "a Bulwark paid with Concentration" in `front-line.test.ts`. The scripted wizard's `shield`, `swing` and style `sword` in `game/tools/wizard/mind.ts`.
