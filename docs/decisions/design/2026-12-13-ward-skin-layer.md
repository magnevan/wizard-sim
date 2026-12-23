---
status: superseded
date: 2026-12-13
topic: Visuals and deaths
superseded-by: design/2026-12-23-ward-arc-over-the-head
---
# Glass wards are a skin on the body, not a bubble

**Context.** Phase 3, step 2: the wards ([thread](../../threads/spell-effects-3d.md)). Codex first built every glass ward (the elemental wards, the mirror ward, the Mending ward and the heal's imbue) as an egg-shaped glass bubble round the wizard, the lead element taking the glass over. The user asked: "can we try a version of the skin that is layered directly over the player instead of a bubble?", so a second style was built beside it for comparison.

**Decision.** The layer (the user: "I like the skin version better"). The ward is a thin glass shell over the wizard's own mesh (robe, hat, arms), following its pose, fresnel-bright at the silhouette and clear in the middle so the robe and seat colour show; the same element looks as the bubble had (Fire licking up the body, Cold frost, Water a running film, Lightning arcs, Arcane runes, Steam vapour, Life pollen; the mirror clear gold-rimmed glass; the imbue lighter and fading), with its raise, hit flashes, flicker when weak and break into shards (`view3d/fx/ward.ts`, `ward-glass.ts`). Frames: `ward-layer-14.png`, `ward-layer-26.png` and the hit-and-break clip, sent in the chat.

**Rejected.** The bubble: an outline round the wizard that reads as a separate object. The bubble renderer and style knob have been removed. Stone armour is not a skin: it's the orbiting slabs ([record](2026-12-13-stone-ward-slabs.md)).

**View 26.** Secondary coats use broader patches. Secondary Lightning traces two violet arcs on opposite edges of the body so Life keeps the green centre and pollen. See `ward-layer-mix-26.png` for Life ×2 + Lightning, Fire ×2 + Arcane and Cold + Water.
