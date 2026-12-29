---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# A root holds the ox as a rope does, and is a body only while it is taut

**Context.** In [the fight for the yoke](../design/2026-12-29-the-fight-for-the-yoke.md) roots hold an ox who walks by his own rules (`ox.ts`), and only the one he strains against may be hit.

**Decision.**
- **A root is a point and a length.** His chest never comes further from the point than the root is long; at its end he slides along the circle, or stands and strains. Taut is that distance within 0.4 u of the length while he pulls.
- **Taut, it becomes three bodies along the line** that share its health, so every spell, beam and lock-on works on it as on any enemy, and a wide blast counts once. Slack, it has no body, so nothing can hit it, mark it or be stopped by it.
- **`furrow-yard.ts` wraps a mode** (`withYoke(mode, site, ready)`) and asks where through a `YokeSite`: middle, hook, door, ways in, Turid. The view asks the mode for the same site (`Mode.yokeAt`), so another room or land needs markers and no code of its own. `ox.ts` learns only four things from it (`OxRules`): where he is bid, how far he may go, how near the bell he stops, and that he is steady.
- **All of it is in `w.yoke`**, in the snapshot. The view keeps splinters and the ends of cut roots on its own clock.
- **Ferns and roots are placed by him, not by the yard**: a root that takes hold again goes down behind him but at least 9 u from the middle, since nearer no spot in the yard is far enough away to pull it tight.
- **The yard is a rope too.** While the yoke is fought his chest goes no more than 2 u past the yard's edge (`YOKE.leash`), wherever the bell is, and a root that takes hold again is never longer than the first ones (`YOKE.long`). Without both, a bell carried off down the road drew him along, and the next root was as long as the way he had come: it never came taut.
- **Thorns keep off what is to be cut.** No boar's thorns come up on him or over a root, those already there wither as one goes down across them, and there are nine stretches at most (`Mode.thornsMay`).
- **Taut it is drawn as one straight line** from the beam's end to the ground. The bodies lie on the sim's line, which starts past his hip.
- **It holds him backwards too.** He backs off when somebody leans on his head or is shut in between him and a wall; a root at its end stops that step.
- **There is one yoke, on the bone of its name in his model** (`ox-model.ts` `yokeAt`). The fight moves and paints that one and draws the roots from the two ends of its beam (`view3d/furrow-yard.ts`); the sim's `rootSide` says which end, by where the root goes down. One that goes down straight behind him passes the flank that faces the view.

- **Who has left counts for nothing.** A seat whose keys and aim haven't changed for 20 s (`CARRY.away`) lets a friend take what it carries, and doesn't keep a round from starting over; with nobody at the keys, everybody counts.

**Rejected.**
- Letting the bell fall from an idle hand: whoever stands still and thinks for 20 s would lose it. A friend taking it costs them nothing until somebody wants it.
- Roots as walls or springs: a spring needs tuning against his pace, and he creeps.
- Bodies that are there all the time and can't be hurt while slack: they catch lock-on, beams and goblins' paths, and show a health bar for something that can't be hit.

**Consequences.**
The roots that tear out between two rounds are those that were cut, whose places stay in `w.yoke` until the next round is set out (`rootsCut`); the view adds some round him where fewer than six were.
The whole yoke is `ox/yoke.glb`, fetched when he first wears it; `furrow/yoke-broken.glb` is its two halves.
The numbers in `YOKE` were set with a scripted party (`sim/test/yoke-party.ts`), three seeds each: one wizard 119 to 147 s and 5 to 77 health lost, two 96 to 110 s, four 95 to 140 s with one fall at most. The runs swing: a change of a tenth in one number moves a single seed by a minute, so read the three together. A party that never touches the bell is still at full yoke after 150 s.
