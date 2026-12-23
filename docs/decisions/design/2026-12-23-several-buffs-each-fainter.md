---
status: accepted
date: 2026-12-23
topic: Visuals and deaths
---
# Several Sigil buffs on one wizard keep their own looks, each fainter

**Decision.** Each buff on a wizard is drawn as it is on its own, all at once, and the more kinds there are the fainter each gets: whole alone, a little over half with two, about 40 % with three and 30 % with four. The Opening and Haste count and fade with the rest. The same buff twice counts once, and so does a mix from one cast. Regeneration is quiet even alone, so it keeps at least 80 %. Steam's cloud stays as thick, because it hides you. The reach circle on the floor and the Opening's link keep their strength, since they tell a partner where to stand.

**Why.** Three or four full effects bury the wizard. Shown four looks, the user kept everything at once: "we can try muting the intensity somewhat and play around with effects that way, but i don't want to fundamentally change how they show".

**Trade-offs.** Each buff is a little harder to spot in a crowd of them. How much they fade is a slider in the Tune panel (F2, URL options, "Several buffs: how much each fades", `?buffmute=`): 0 fades nothing, 1 makes them share the strength of one.

**Rejected.** By the user, from pictures: a ring at the feet with a piece for each buff, ribbons of light circling the body, only the newest shown in full. Fading harder: the fire turned into a ghost of itself.

**Record.** Thread "Design buffing friends in co-op", 2026-12-23. Rules: [several Sigil buffs](2026-12-23-several-sigil-buffs.md). Code: `auraStrength` in `view3d/fx/sigil-body.ts`.
