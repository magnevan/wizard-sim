---
status: accepted
date: 2026-12-14
topic: 3D view
---
# A beam's target shows its new statuses and hit flash only once the beam's look reaches it

**Context.** The sim applies a beam's hit, and its Chill, Shock, Burn or Wet, from the beam's first tick. The beam's line takes `LIFE.grow` (0.1 s) to reach out (`fx/arcane.ts`), and a carried element's stream (Cold, Fire, Water, Steam) has a front that travels at 26–28 u/s on top of that. So the target turned frosty, sparked or flashed white before anything visibly reached it: two blind judges failed the Cold and Lightning beams' hits for it ([#50](https://github.com/magnevan/wizard-sim/issues/50)). The status look is read in four places: `fx/statuses.ts` (glints, breath, the frost box, sparks, drips, embers), `fx/lightning.ts` (stunned arcs), `bodies-track.ts` (the model's tint, frozen pose, shock flicker) and `fx/standins.ts`. The white hit flash comes from the beam's first `hit` event (`bodies-track.ts`).

**Decision.**
- `beamsArriving(w)` (`fx/arcane.ts`) lists the bodies a beam has hit before its look reaches them, each with the seconds left. The target is the first body along the beam, found the way the sim finds it (walls aside); before the beam's first tick it looks along the aim. Arrival is the later of `LIFE.grow` and the front's travel, `(reach − staff offset) / front`. `BeamLookDef.front` holds each look's front speed: the looks with a travelling stream set it to their `FRONT_V`.
- `StatusHold.view(w, t)` (`fx/status-hold.ts`) returns the world as drawn. While a body is in that list, it shows only the statuses it showed in the frame before (burn, chill, frozen, stun and wet are zeroed in a copy of those five arrays). With nothing held, it returns `w` itself. It keeps one memory per world, and asked twice for the same world and time it gives the same answer.
- `Spells3D.frame` draws every effect from `statusView(w, t)`. The view (`view3d.ts`) and the effects lab (`lab/cast3d/main.ts`) draw the bodies from it too.
- `bodies-track.ts` starts a hit's flash after the time left, when the hit lands on a body a beam is still reaching.

**Why.**
- One masked view covers every reader of the statuses at once, so no effect can show a status early.
- The sim and its hash are untouched: the copy is the client's own.
- Checked with `npm run fx-sheet -- "arcane,arcane,cold,cold/force" ... --t 0.05,...,0.3 --view 5 --q aim=6,0`. The goblin stays plain while the cold stream travels and turns frosty, with its flash, at 0.2 s, as the front lands. Lightning's arcs and flash come at 0.1 s with the line, Fire's burn at 0.2 s.

**Rejected.**
- Holding each status for a fixed `LIFE.grow`: Cold's and Fire's streams take longer to land on a far target (0.17 s at 5 u, up to about 1 s at the full 30 u range).
- Holding inside `statuses.ts` alone: the model's tint, the hit flash and Lightning's stun arcs would still come early.
- A delay in the sim: it would change what happens, not only what is drawn, and the hash.

**Consequences.**
- A status that a held body already showed keeps showing. A body that a frame before had something else (a Cold ring's chill) is unaffected.
- The memory is the frame before, so a seek or a jump of more than 0.25 s starts it empty. A frame drawn mid-way through the hold then shows no new status, which is what a continuous run shows too.
- The HUD's marks (`hud-marks.ts`: the burn and chill bars) draw from the same `statusView(w, t)`, so they show up as the beam's line arrives, not before (#156). A hit's damage number still comes with the hit event.
- A Lightning beam's chain jump (every `beamModEvery`) waits too (#155): `fx/lightning.ts` starts the hop's bolt after the time `beamsArriving` gives its first target, and `StatusHold` holds the second body's statuses for the same time (it learns the body from the `zap` event's end point, so a frame that drew several sim steps may miss it). A held arc's hops and other zaps come from their own event and draw together.
