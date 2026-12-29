---
status: accepted
date: 2026-12-29
topic: 3D view
---
# An Arcane arc shows the blast its full circle shows

**Context.** The user, after a co-op evening: "the visual for an arc was different than full circle for shift+right click which felt like a bug". The replays of that evening show Arcane + Fire + Lightning cast both ways. The ring is told what to draw by its compiled spell, whose look is Fire. The arc is told by its event's element mask, and the Fire, Frost and Splash bursts claimed a mask only when it held their element and Arcane, nothing else. With Lightning in it too nobody drew the blast, and the stand-ins had stepped aside for Lightning's fork, which isn't drawn for a burst Arcane leads. What was left was a faint glyph on the floor.

**Decision.** `burstBlast` (`from-sim.ts`) leaves Lightning out of a mask that holds Arcane, so the arc draws Fire's or Frost's blast as the ring does. A test compares the two for every mix Arcane carries. The other way round, the Arcane + Lightning ring still had the stand-in's flat navy and white rings drawn over its own circle, which its arc never had; the stand-ins now step aside for every ring in `isArcaneCarried`.

**Left as they are.** Earth's arc is a line of stone and its ring a quake, and Lightning's arc is a fork while its ring strikes whoever is near: those differ by design. Lightning + Steam draws a steam arc and a ring of zaps; the ring has no blast of its own to match.

**Rejected.** Sending the compiled look with the arc's event: the sim already sends one, but it names the form (Arcane), not what it carries, and changing it would alter the sim for a drawing's sake.
