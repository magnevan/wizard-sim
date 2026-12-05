---
status: accepted
date: 2026-12-05
topic: 3D view
---
# A burst with extras draws its leader's own burst

**Context.** Under rule set C a burst (Shift+LMB aimed away) keeps its leading element's look whatever else it holds; the extras change what the hit does (Cold shatters, Lightning chains, Arcane bursts, Water pushes: `rules-c.js` gives a burst no carried look, and `compile.ts` sets look to the form). The 3D effects claimed a burst only when its element mask held their element alone (`e.els === 1 << EL.ice`), so an Ice or Stone burst with any extra fell back to the flat stand-in. Found 2026-12-05 by sheets of every burst with an extra: the Arcane bursts carrying an element already drew (combo-23), and the Shock burst with Cold or Fire matched the plain one.

**Decision.** `ring-shape.ts` `burstLead(els)` names the leading element of a burst's mask in the rules' order of forms (Life, Earth, Arcane, Ice, Lightning, Water, Fire, Cold); `isEarthLine` and `isIceBurst` claim any burst their element leads. The extras show only on the bodies hit (burning, chilled, chained) until the user decides how they should show on the burst itself.

**Rejected.** Reading the caster's spec to find the leader: the burst event carries only the mask, and the stand-ins and the effects already key on it.
