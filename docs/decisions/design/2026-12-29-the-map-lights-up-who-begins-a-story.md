---
status: accepted
date: 2026-12-29
topic: World, map and story
---
# The map lights up whoever begins a land's story

**Decision.** On a land with a story of its own, the map (M) shows the one who begins it, lit up like a place somebody has told you of: Morten's gate, or Hanna's cart. The mark goes once they have said all they had to. Morten's comes back when one of the three leaders is beaten, because he then has something to own up to.

**Why.** A fresh player of [the gang](2026-12-29-the-gang.md) took the other road at the first fork, met nobody and fought four camps with no reason to ([playtest](../../explorations/2026-12-29-cold-playtest-the-gang.md)). They had opened the map first and went where it glowed. With the gate lit up, the next player followed the story to its boss.

**What it costs.** The map names one person before you have met them. It stays a hint: nothing on the road itself points there, and whoever goes elsewhere still has every fight. This changes "no log or marker says it" in the first record.

**Rejected.**
- Somebody waiting at the start: they would be there only once the party had gone by, or stand in the first picture of every land.
- Putting the gate where every road passes: most lands have no such place, and more of them would be thrown away.

**Record.** `opens` in `game/packages/sim/src/land-tales.ts`, `opensNow` in `bystanders.ts`, drawn by `game/packages/client/src/land-map.ts`. The user hasn't seen it yet.
