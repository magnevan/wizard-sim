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
- **He is lowered by the group round his model** as he lies down (`furrow.ts` `lair`), and the yoke hangs in `view3d/furrow-yard.ts`, so his model can be replaced without touching the fight.

**Rejected.**
- Roots as walls or springs: a spring needs tuning against his pace, and he creeps.
- Bodies that are there all the time and can't be hurt while slack: they catch lock-on, beams and goblins' paths, and show a health bar for something that can't be hit.

**Consequences.**
`yoke.glb` and `yoke-broken.glb` are the delivered models with their picture at 512 px. When the ox's own model wears a yoke, one of the two has to go: call `wear(false)` while `w.yoke` is there, or drop `neck` here.
