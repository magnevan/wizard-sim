---
status: accepted
date: 2026-12-15
topic: Content pipeline
---
# A set piece may be stretched up when its footprint can't grow

**Context.** The battery's defence tower is a Meshy model about as tall as it is wide. Each tower stands against the yard side of the 3 m wall. Wider than 4 × 4 u, its footprint laps onto the wall, and compile requires a set piece to stand wholly on one terrace. `fit.py` scales a set piece evenly, so the narrow side binds: the tower came out about 2.5 m tall, under the wall it is meant to stand over. The map lead asked for it narrower and taller.

**Decision.** A kit piece can say `"stretch": true`. `fit.py` then scales it evenly across, to fit its footprint, and on its own up, to fill its height. The defence tower is 3.2 × 3.2 u and 3.6 m tall, about 1.8 times its own proportions upward. Other set pieces keep the even scale.

**Why.** It is a single switch in the fit step, and the tower's walls, banners and band read well taller. The battery's view already puts each flame head on whatever top the model has (`view3d/battery.ts`).

**Rejected.**
- A raised platform under the tower: it would be a new terrace in the yard, with its own edges and steps, for a tower no one walks onto.
- A new Meshy model, taller and thinner: it would cost credits, and a picture and an OK first. Worth it if the stretched one reads badly up close.

**Consequences.** The door and the shield stretch with the rest. Most noticeable from the yard.
