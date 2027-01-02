---
status: proposed
date: 2027-01-02
topic: Weapons and guards
fights: [shields]
fights-line: Trial, off: you carry two of five weapons and an off hand that you choose
---
# Weapons you choose and carry

**A trial, off by default** (`FRONT.gear` 3): "New combat, with weapons you choose" and "Weapons you choose". You begin each go with two weapons and an off hand of your choice, and change them on a screen of their own.

**Carrying.** One weapon is in hand, the other on your back; Tab (the right stick pressed) swaps in a quarter of a second, once the last swing's rest is over. None of it holds a Binding or wears out, and no guard can be conjured. Runes cast on the Weapon key go into the one in hand, as before, and are gone when you swap. Every weapon takes any runes, and its third swing in a row ends in a burst of them.

| | What it is for | Its own trick | Gives up |
|---|---|---|---|
| Sword | getting in close | a Blink next to an enemy makes the next swing the heavy one, and gives most of its price back if it lands | |
| Maul | standing in a crowd | a hit breaks off the blow an enemy winds up; the third throws everybody round you down | both hands |
| Spear | holding a line | goes through everyone in a row; the third pushes them back | a little harm |
| Bow | one enemy at a time | flies over the others to the one you point at, harder for each shot without a step; the third bursts | both hands |
| Whip | crowds, from a few steps off | wide and far; the third jumps on to three more | much of its harm to each |

| Off hand | Hold Space |
|---|---|
| Bulwark | [the shield paid with Concentration](2027-01-02-a-shield-for-who-stays.md) |
| Prism | stops spells and beams from the front for Concentration, and letting go sends a beam back; blows and arrows go through |
| Hourglass | you stand still, and runes come back twice as fast for 12 Concentration a second, only in a fight |

**The screen.** I, a click on the weapons beside your numbers, X at the weapon rack in the hall of doors, or the button under the rules in the book of fights. Three places, and under them what can go there, each with what it is for, what it gives up, and how it stands in harm, speed, reach and width. Beside the numbers stand the weapon in hand, the other and the off hand. The one in hand shows the runes in it, grey while you can't pay for them; pointing at one tells what it does. In a fight a new choice waits for the next go.

**Why.** The user wants playstyles that differ (chat, 2027-01-01), and asked for this set: "Can you build the rest of the weapons/offhands out as well?" and "We need to make UI to display and choose between weapons, icons, tooltips etc" (chat, 2027-01-02). Single choices follow their comments on the plan:
- The bow: "precision take downs?", and "Maybe they should all be arched", on a first version whose third shot alone went through everybody.
- The spear: "This is the default tank choice, so we don't want it to feel too weak". It doesn't make enemies turn on you ("this feels kind of unnecessary?").
- The hourglass: "giving you rune regen at the cost of not letting you move, maybe draining some concentration".
- The slot beside the weapon is for shields and talismans alike, and free of Bindings.
- Runes are infused in the fight and not picked on the screen ("I though that was still infused").

**What the scripted wizard says.** Level `player` made to play by the weapon alone (`player+arms`: infused with Fire and Lightning, beside plain wards, heals and Blinks), New combat, five fights of four goes each. The sword, the spear and the whip with a Bulwark held up, the maul and the bow without:

| | Won of 20 | Health bars lost |
|---|---|---|
| Sword | 13 | 1.19 |
| Maul | 12 | 2.20 |
| Spear | 13 | 1.33 |
| Bow | 11 | 2.49 |
| Whip | 12 | 1.24 |

They win about as often, with so few goes that two or three wins more mean nothing, and the two fought without a shield lose about twice the health. In a run of its own on `gang-open`, eight goes each, they won 8, 5, 8, 5 and 8 in that order. A first table (12 to 14 wins each) came from a wizard who mostly cast spells and landed its first blow after 17 to 65 seconds, so it said little about the weapons. The bow came out far ahead at first, 35 to 40 harm a second on one enemy against the sword's 25 to 29, and its shots were cut.

**Rejected.**
- Runes picked with the weapon on the screen: the user took it out.
- The healing hands, a Leaf that heals who stands near you, the trident, the wand and the buckler, by the user's comments on the plan. They are still there without the trial.
- A weapon picked by the first rune cast into it, as without the trial: any rune should fit any weapon.

**Costs.** Two more keys (Tab, and I outside the fight), and a block of three pictures more on the screen.

**Not built.** Choosing with a gamepad beside somebody at the same keyboard (they carry sword, maul and Bulwark). Finding weapons out in the world, staffs for casters, and a raised shield that covers a friend behind you.

**Record.** `LOADOUT` in `game/packages/sim/src/config.ts`, `gear.ts`, `gear-blows.ts`; on the client `gear-look.ts`, `gear-chips.ts`, `gear-panel.ts`. The swings that differ are in `art/live-pose.ts` (`TIMED`), the sounds in `audio/blows.ts`. Tests: `gear.test.ts`. The scripted wizard takes `--gear spear,sword,bulwark`.
