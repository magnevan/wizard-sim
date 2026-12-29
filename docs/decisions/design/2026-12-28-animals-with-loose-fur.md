---
status: accepted
date: 2026-12-28
topic: Visuals and deaths
---
# Animals wear loose fur, and cursed ones turn to smoke after dark

**Decision.** The wild animals of the lamps story are sculpted by Meshy from Astra's drawing, and Astra gives them their bones and moves. Over the sculpted body lies a short loose fur that stirs when they run (`view3d/pelt.ts`): ten thin layers of the body itself, each a slice through tufts. It is long on the back and tail, and nearly none on the mane, legs and face, so the big painted clumps still show.
- **A cursed one is smoke from dusk to sunrise**: black, soft at its outline, with a tail of smoke behind it when it runs, and only its pale eyes sharp. It throws no shadow. At dusk the smoke takes the body from the rump forward, along a torn, darkening edge; at sunrise it goes back.
- **A doe and a brown stag are in the game** as pieces a land can place (`dress.doe`, `dress.brown-stag`, and each with `-cursed`). They graze, look up, wander, and bolt when a wizard comes within 8 u. Like [the animals of the yards](2026-12-28-yards-tell-who-lives-there.md) they are only for the eye. No land places them yet.
- The white stag and the wolf are made too, but wait until there is a fight for them.

**Why.** The user approved the five paintings of the story, then asked for better fur than a plain model's, which might take other techniques. On a trial of three kinds they picked this one, and on seeing it move, by day and as smoke, said it looks good enough.

**What it costs.** Two models of about 1 MB each, fetched only when a wizard comes near one. A deer by day draws about 40,000 triangles with its shadow, one of smoke about 25,000, in four or five draw calls. The smoke is drawn on a rough copy of the body, which cut it from 90,000 and can't be told apart. Frame time on a real graphics card is not measured yet.

**Rejected.**
- Only the sculpted body: cheapest, but its hard outline looked like carved clay.
- Tufts as separate cards: they looked like feathers.
- Astra's own bodies: they moved well but looked like carved wooden toys.
- The shades' ray-marched smoke (`view3d/shades.ts`) for four legs: it needs a shape written by hand for each animal, while layers of the body fit every animal and move.
