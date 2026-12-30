---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# A step of a deal may take ten minutes, and a seed as many steps as it has

**Decision.** `scripts/deal-lands.mjs` gives each step of a seed (scene, compile, walk, weather) 10 minutes, counted anew as each begins. No seed goes on for more than 8 minutes after the deal's own time is up, so a publish keeps within its 25. A dealer that is stopped is not listened to any more, and the log names the seed it was at.

**Why.** Good lands of the long furrow were thrown away. A wide land compiles for 2.5 to 3 minutes with four dealers on four cores, and one step had 3. A whole seed had 9, and theirs takes 6 to 9, because the ox is walked home on each. Four seeds whose files were left behind when dealers were stopped were walked by hand, and the ox came home on all four. When a dealer's answer crossed with its stopping, the whole deal crashed (`write EPIPE`).

**Rejected.** Not walking the ox home on each: that walk is what shows that the road can be led along.
