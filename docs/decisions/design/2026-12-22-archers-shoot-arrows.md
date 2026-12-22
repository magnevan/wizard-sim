---
status: accepted
date: 2026-12-22
topic: Visuals and deaths
---
# Archers shoot arrows: wood, iron and pale vanes, twice as fast

**Decision.** An archer's shot is a wooden arrow, the one nocked on its bow, instead of a glowing pink ball. It flies at 12 u/s instead of 6. On a wizard it breaks into splinters; off a wall, a barrier or a guard it is knocked back and tumbles to the floor; a miss dips and stands in the ground for a moment. It gives no light, so it doesn't read as a spell.

**Why.** Magne's pin p38 at the battery (issue #582): "enemy archer hits are weird (slow moving bubbles)". The ball was the placeholder for an Arcane bolt, at 1.4 times a wizard's walk.

**The speed.** The look is what he asked for; 12 is the builder's number. In a scripted duel at 9 u (42 shots each), a wizard standing still was hit by all of them, one walking by 6, and one who only sidestepped 0.35 s after the arrow left by 18 (24 at the old speed). At 14 the late sidestep stopped working. The balance report's bots take 1 to 5% more damage. The bow is drawn for a second first, as before.

**Unchanged.** Its damage, and that it hits as one Arcane rune: Arcane wards still answer it. The shield fight's volleys are counted, not flown, and don't use it.

**Rejected.** Telling an arrow by its owner being an archer: a Mirror's parry makes the wizard its owner, and it would turn into a pink ball on the way back. It has its own missile type (`MISSILE.arrow`).
