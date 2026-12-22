---
status: superseded
superseded-by: [code/2026-12-22-line-in-the-opening]
date: 2026-12-22
topic: Sim and determinism
---
# The sergeant is a body the bout moves itself, with its own state beside the drum's

**Context.** The first stage's bout needs a figure who follows, swings, opens, thrusts and kneels, counts who is taking part, and hands over to the drum, all under rollback.

**Decision.** `World.bout` (`sim/src/bout.ts`) holds her phase and clocks and, per seat, what they have shown and how long since they pressed anything or stood on the floor. She is a rooted body (archetype `sergeant`) that `tickBout` places each tick. Blows reach her through `Mode.struck`, inputs reach the idle clock through `Mode.press`, and she ends by calling `breakLoose`. The view plays her clips by her phase ([maul-led moves](2026-12-22-maul-led-moves.md)) and draws the reach, the thrust's line and the opening on the ground.

**Why.** The enemy machine in `enemies.ts` locks a spot and hits once per wind-up. Her swing needs a follow, a chosen target and an opening, and nothing of the chase, stun or status rules.

**Rejected.** A new attack type in `enemies.ts`: the brute's rules would grow branches only she uses. A shockwave like the brute's slam: a swing that lands on one tick is easier to read and to hop. State in `w.drum`: the two have different lifetimes and tests.

**First values** (`BOUT`, unplayed):
- **Swing.** Raise 1.2 s, long enough to see and not to stall a party; 3.5 s the first time at each wizard, to read the prompt. The fall takes 0.6 s, so a player reacting to it in 0.2 to 0.4 s is in time.
- **The hop against her.** Any hop pressed while the maul falls, or in the last 0.6 s of a thrust, beats that blow, though the guardless hop protects only 0.3 s elsewhere. The hop's keys light exactly then; before it the prompt only says to wait. Lighting them with the raise asked for a press that still got hit, and lighting them for the last 0.3 s left no time to react.
- **Reach and follow.** She walks at 5 u/s (a wizard 4.2), stops 1.8 u off and reaches 4.5 u, so walking away during the fall (2.5 u) stays inside.
- **Opening.** 2.8 s until the target has landed a Heavy (walk back after the hop, charge, release), 1.5 s after.
- **Thrust.** 0.8 s, 0.12 s quicker per hop, never under 0.45 s, so a hop pressed 0.2 to 0.4 s in still beats the quickest. Its line stops turning 0.15 s before it lands.
- **Damage.** 6 hp: it is felt, and nobody is near fainting from it.
- **Where.** The floor is 14 u round the drum; she stands by 7 u east and 8 u south of it.

**Choices the design left open.**
- The 25 s before she starts runs from the first lit blade, whether or not that wizard has Struck, so a player who ignores the prompts still meets her.
- Both time limits wait for a lit blade, and neither cuts off the kneel and rise: a party that never conjures has no bout to cut short.
- A mouse only moved is not input: the aim is relative to the wizard, so it changes whenever they are pushed.
- "All finished" is checked between blows, so an opening is never cut off under a friend.
- Once she comes, the Strike and Sweep prompts stop: both glance off her.

**Consequences.** Thrusts happen only while someone still has to land a Heavy, or while she spars for a friend: alone, the first Heavy ends the bout. She walks straight and round the drum only, so the room's floor has to stay open. Spells would pass her mode hook; only the weapons-only Sigil is unlocked here.

**Record.** [The first stage](../../explorations/2026-12-21-first-stage.md).
