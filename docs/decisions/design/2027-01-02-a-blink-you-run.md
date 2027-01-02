---
status: accepted
date: 2027-01-02
topic: Visuals and deaths
---
# A Blink over open ground is run, in a tenth of a second

**Decision.** Where the way is open, a Blink is drawn as the fastest of charges. The wizard runs the whole way in 0.06 to 0.12 s, bent into it, and drags a streak in the colour of their robe. A few glass copies in mid-stride hang along the way, low dust rolls off it, and small enemies close by rock aside. By night all of it darkens with the hour, the dust the most. Shared recordings and the help panel show the same run. The rules are untouched: you are there at once, and may cast or walk from that very tick.

Through rock, a wall, a big enemy or a shieldbearer a Blink keeps its old look: a glass copy of you cracks and folds where you stood, and a ring shows where you land. With [walls that stop Blinks](2026-12-31-a-blink-priced-by-distance.md) (part of New combat) no such Blink happens, so there every one is run.

**Why.** The user: "Maybe we could make some visual that's a bit more like a _very very_ fast charge?" and "I want some visual that indicates that the path between needs to be physically open because you are physically moving to some degree" (chat, 2027-01-02).

**Costs.**
- For up to 0.12 s you are drawn behind where you are. A goblin that swings then swings at where you stand, not at where you are seen.
- Two looks for one spell, as long as today's rules let it through walls.

**Picked** by Magne on 2027-01-02, over the copies alone and over the streak alone with more dust.

**Rejected.**
- Moving the wizard for real over those ticks: they could be hit or stopped on the way, and the spell has to be instant.
- A dash through rock: it would say the opposite of what it is for.
- Clear glass and white lines for the streak: a grey tangle, with no hint of who it was. In gold it read as Fire.

**Record.** `view3d/dash.ts` (the body), `view3d/fx/dash-trail.ts` (what it leaves), `view3d/fx/dash-time.ts` (the timing, and which Blinks are run) in `game/packages/client/src/`; `blinkOpen` in `game/packages/sim/src/cast.ts`.
