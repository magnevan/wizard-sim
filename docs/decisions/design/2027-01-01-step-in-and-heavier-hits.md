---
status: proposed
date: 2027-01-01
topic: Weapons and guards
---
# A swing steps up to whom it is meant for, and hits land heavier

**A trial, off by default**, part of ["Runes built into the sword"](2027-01-01-runes-through-the-weapon.md) in the fights room, alone or with New combat.

- **Step in** (`FRONT.step`, try 2.5): a blow of the sword or the maul at an enemy out of reach by no more than this carries you up to him while it winds up. He is the one near the cursor, or nearly in line with it. If somebody you mean is already in reach, or nobody is there, you swing where you stand. Never from behind a raised guard ([why](2027-01-02-a-shield-for-who-stays.md)).
- **The shield hops back** (`FRONT.leapBack`, try 3 u, in place of its 1.5): Shift + RMB, facing them, and it still shoves who stands before you. It is ready again after 12 s (`leapRest`), or at once when a blow of yours lands. Pressed before that it costs nothing and says so.
- **Heavier hits** (`FRONT.feel`), drawn and heard only. Who swings and who is struck hold for longer (about 0.08 s with the sword), longer still for a kill or three at once. Bright shards fly on along the blow, farther the harder it hit. The body tips farther. The view jolts a little, but not for bare steel that kills nobody. What they sound like: [three blows, three sounds](2027-01-01-three-blows-three-sounds.md). Apart from this knob, a blow that spends the weapon's own runes (`FRONT.infuse`) sounds like the element it carries, no longer always like Fire.

**Why.** The user, on the clips of the built-in sword: "I could see craving some more movement tricks like leaping forward. Shield maybe offers a leap back", and that effects and sound need work "to make hits feel more satisfying and powerful". Then: "The blink forward is a good gap closer I think. I'm a little worried that movement will feel more awkward with only mouse control [...] I'm trying to think how diablo does it" (chat, 2027-01-01). In Diablo one click on an enemy walks up and strikes. With the mouse you walk where you look, so you can't back away from somebody while you face him: the hop is for that.

What others write about hits agrees on a few things, and we kept to them: stop both bodies and not only the one struck, some 60 to 120 ms; shake for what matters and not for every blow, or nobody notices; sounds in layers, a sharp one, a body and a low weight; and all of it in the same instant ([a primer](https://uhiyama-lab.com/en/notes/unity/unity-game-feel-hit-feedback/), [another](https://freegamesprites.com/es/news/game-feel-2d-combat-juice-tricks)). Much of it was in the game since [the timed blows](2026-12-15-weapon-blow-timeline.md).

**No way out.** The step goes to an enemy or not at all. A stun, a root or a grabber's hold ends it on the spot, so a swing doesn't tear you out of a hold, and a shove carries you as it would anybody. The hop gains who walks away 2.9 u, one in 12 s without a fight: 4 % on your walk, where a Blink is 20 u. At 6 s it was 9 %, so it waits longer.

**Costs.** You are moved without asking to be, and may be carried into a crowd by a swing that was meant to miss. A longer stop on every hit can feel sticky with fast blows.

**Rejected.** A charged leap toward the cursor: the charging Blink closes the long gap already, and two ways to do it would compete for the same moment.

**Record.** `stepIn` in `game/packages/sim/src/hands.ts`, `guardRetreat` in `guards.ts`; in the client `view3d/hitstop.ts`, `crash` in `view3d/fx/weapons.ts`, `composeBlow` in `audio/blows.ts`. Tests: "moving up close" in `front-line.test.ts`.
