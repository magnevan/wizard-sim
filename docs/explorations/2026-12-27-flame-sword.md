# Would you draw a sword with full rune pools?

2026-12-27 · **Offline prototype, awaiting player feedback.** [Weapons thread](../threads/weapons.md) · [Standard weapons](../current-state/weapons.md) · [Combat pillars](../vision.md)

**Pick up here.** Try the Flame sword against the goblins. Look for the first moment you wanted to swing even though you could cast, and the first time the sword got in the way of a spell. Record the exact runes and what you expected. Those two moments should guide the next change.

## Why we tried this

The [original balance target](2026-11-05-weapon-dps.md) made a weapon a cheap source of damage between spells. In the user's playtest, starting with full pools gave plenty of burst. Between casts, repositioning often felt better than attacking. Preparing the next spell also takes away the empty queue you need for a Strike. A Binding and a movement penalty made the occasional swing expensive. Faster regeneration later in the campaign would make those gaps even less important.

We want a wizard who fights mostly with a weapon, a wizard who alternates between spells and swings, and a wizard who never equips one to all have good reasons for their choices. A defensive frontline player should also be able to keep a friend safe by interrupting an attack or holding enemies back.

The experiment gives the sword a use for the runes you **do** have. You trade some ranged magic for a different way of fighting. A sword occupies your actions, while an aura or turret keeps working as you do something else. That's the case for freeing the Binding. An unconditional Fire bonus would reward a fireball wizard for carrying a sword they never swing.

## Try it

Open the [practice ground](https://magnevan.github.io/wizard-sim/?room=practice&sword=1) for the controls, then [the goblins at the war drum](https://magnevan.github.io/wizard-sim/?room=foes&at=horn&sword=1). Repeat [the same encounter without the trial](https://magnevan.github.io/wizard-sim/?room=foes&at=horn). (On your own copy, `npm run dev` in `game/` serves the same addresses at `localhost:5187`.) It works offline only: an online match ignores `sword=1`. Use the same rune settings on both runs.

Conjure with **D + F, then Shift + RMB** on the default keys. The cue at the top shows what RMB will do. Hold **left Alt or Z** to move away from the cursor at about 80% speed while aiming forward. Retreat remains available for a quick escape.

| Queue when you press RMB | Tap | Hold past 0.25 s and release |
|---|---|---|
| Empty | Quick slash | Wider, harder melee hit with more knockback |
| Fire, including repeated Fire | Extended slash, longer with more runes | Traveling crescent, stronger and longer with charge |
| Earth + Fire | Extended slash carrying both elements | Crescent carrying both elements |
| Earth alone | Ordinary Force | Ordinary charged boulder |
| Life + Fire | Ordinary healing Force | Healing beam with Fire resistance |

**Only Force changes.** Strike and Heavy are two timings of the same button. Empowering Sweep as well would take over Place. With an empty queue, Shift + LMB still Sweeps and Shift + RMB still Retreats. With runes, Place, Burst and Self keep their normal rules. Shield and Sigil casts are untouched.

The trial checks for Fire left in the queue after combinations and cancellations. Steam alone doesn't qualify. Runes committed to a swing are spent when the attack starts. If a stun breaks the swing, or the sword goes away while you hold, they're lost, as with a stunned spell. Runes entered during the swing prepare the next action. Mixed attacks carry elemental effects through the slash or crescent. A fireball's projectile and explosion don't come along with it.

## What to watch in the first session

| Try this | What the result would tell us |
|---|---|
| Start with full pools. Let one goblin close, then try the group. | If the sword only comes out when dry, find out whether reach, safety or damage held it back. |
| Start a plain Strike and queue Fire before contact. Then try the reverse, spending Fire and preparing Earth. | A dropped cast, an unexpected attack or a long pause gives us a specific input sequence to fix. |
| Aim at a distant enemy and queue Earth + Fire. Try the same target with Earth alone. | Did losing the fireball prompt a satisfying change of tactics, or did the wizard repeatedly do the wrong thing? |
| Compare a plain Heavy, a paid tap, a charged crescent and Sweep. | Which move did you stop using? What situation did you expect it to solve? |
| Backpedal while composing a spell, then try Retreat under pressure. | Which key the hand prefers. Windows keeps Alt + Space (its window menu) and can keep Alt + Shift (the keyboard layout), so Z is there for Self casts and conjuring while backing away. |

For each surprise, write down **encounter, weapon, queue at press, gesture, expected action, actual action, consequence**. Capture the player's explanation before teaching the matching rule.

The trial changes several things together. If it feels good, isolate the cause by changing one thing at a time. For example, keep damage fixed and remove the goblin interrupt for one run. If the sword feels compulsory, check whether a plain Strike is too safe before restoring a Binding cost.

## What is actually built

- Only the Flame sword gets the free Binding, no carry penalty and unlimited swings. Conjuring still costs runes. Extra Fire in the conjuration adds no power. Repeated Fire **spent attacking** still counts. Guards keep their costs. Arcane disruption can still strip the weapon through the existing uses system.
- The old free traveling Heavy becomes a close hit. The crescent now costs magic. A physical Strike or Heavy and an empowered tap can interrupt an ordinary goblin during its windup. Sweep and the traveling wave don't get that interrupt. Other enemies still need evaluation.
- The trial shortens the Strike and Sweep rhythm from 0.8 to 0.62 s and permits a spell or Retreat after 18% of recovery, down from 40%. These are trial values. Alt and Z work throughout the trial, including without a sword. Alt shows no Inspect card meanwhile.
- An F9 report from a trial says so, and replays with the trial's rules.
- Automated checks covered input routing, attack timing, rune buffering, goblin interruption, Binding cost and repeat use. Headless browser checks exercised the controls. The player verdict on feel, balance and readability is still open.

## Measured before anyone played it

2026-12-28, by a script: four goblins held still within the blade's arc, all runes full, each attack repeated for 10 s. "Per cast" is the damage to all four together. Real goblins move and get knocked back, so this ranks the attacks and doesn't say how a fight goes.

| Attack | Runes | Damage per cast |
|---|---|---|
| Strike with today's Flame sword | 0 | 26 |
| Strike in the trial | 0 | 41 |
| Heavy in the trial, half a second's hold | 0 | 77 |
| Empowered Strike | 1 / 2 / 3 Fire | 113 / 214 / 317 |
| Crescent, half a second's hold | 1 / 2 / 3 Fire | 69 / 152 / 236 |
| Empowered Strike | Earth + Fire | 177 |
| Crescent, half a second's hold | Earth + Fire | 121 |
| Fireball, tapped, without a sword | Earth + Fire | 69 |
| Fireball, charged for a second, without a sword | Earth + Fire | 163 |

Two things to watch for. The quick tap does more than the crescent you wait for, so the crescent is worth it only for its range. Up close, the tap also does about two and a half times what a tapped fireball does, and a little more than a charged one, with the same runes, so with full pools the sword may win too easily.

## Decisions to revisit only when play exposes a problem

**Which spells should change?** We tried Force because giving up a boulder changes how you approach a fight. Replacing Burst would exchange two attacks that can already serve similar purposes. Revisit Burst if players repeatedly need both the conventional Force spell and the weapon attack from the same queue.

Keep existing element priority when conjuring. Reversing Fire and Earth still gives a maul. The trial uses the simplest version of matching any imbued element. A pure Flame sword cannot distinguish that rule from matching the weapon's native element. If that distinction matters, try an Earth + Fire maul next.

| Rule under consideration | Fire alone through an Earth + Fire maul | Earth + Lightning through that maul |
|---|---|---|
| Any shared element | Maul | Maul |
| Every queued element present | Maul | Ordinary Force |
| Spell's leading element present | Maul | Maul |
| Native Earth present | Ordinary Force | Maul |

To separate **any** from **leading**, try Fire + Lightning with the same maul. Lightning leads, so only **any** of those two rules gives a maul attack. Leading-element matching lets Earth, Arcane and especially Life take over many casts while a Flame sword loses access to most mixed attacks. Requiring every element can change a melee swing into a projectile as the player adds a rune.

**Mixed weapons.** The proposed ordinary hit divides elemental strength among distinct elements. A Lightning + Cold whip could trade half its shock strength for half-strength chill. Keep the physical moveset. Check actual stun frequency and freeze thresholds. This distribution hasn't been built across weapons. The current [depth experiment](../decisions/design/2026-12-22-deep-weapons-beat-wide.md) still applies outside the trial.

**Healing hands.** In a Life spell, Fire grants resistance. The sword leaves that heal alone. Before extending the rule, decide whether Healing hands should consistently replace all healing beams or also deliver offensive magic. Try adding resistance during an emergency heal. A sudden change of range or timing could be costly.

**Frontline and friendly fire.** This needs a separate co-op trial. Have one wizard hold a group while a partner attacks it from range. Count attacks interrupted, allies rescued and shots the partner withheld or landed on a friend. Check whether a guard, elemental protection or deliberate displacement gives the pair room to coordinate. No friendly-fire changes are in this prototype.

If the sword earns a place in combat, the maul tests commitment and element priority. The Ice bow tests whether a weapon can offer a distinct ranged style. Leave the rest of the movesets open until then.

## Implementation pointers

- [Input and backpedaling](../../game/packages/client/src/input.ts) and [offline switch and cue](../../game/packages/client/src/main3d.ts).
- [Force matching, payment and contact](../../game/packages/sim/src/cast.ts) in `swordMatches`, `payCast` and `landBlow`. [Sword attacks](../../game/packages/sim/src/hands.ts) in `swordBlow`, [interrupts](../../game/packages/sim/src/blows.ts) in `weaponBlow`, and [traveling waves](../../game/packages/sim/src/structures.ts) in `tickStructures`.
- [Trial tests](../../game/packages/sim/test/sword-trial.test.ts). From `game/`, run `npm test -- packages/sim/test/sword-trial.test.ts packages/sim/test/weapon-swap.test.ts` and `npm run typecheck`.
