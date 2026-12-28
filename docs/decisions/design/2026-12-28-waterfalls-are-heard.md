---
status: proposed
date: 2026-12-28
topic: Sound
---
# Waterfalls are heard

**Context.** The opening has two waterfalls, a high one and a low cascade. Both were silent, as was the court's.

**Decision.**
- **You hear one before you see it**, and it grows as you walk toward it. It sounds from the nearest spot of its lip, so it moves past you as you walk along it.
- **A high fall is deep water in a pool** with a splash on top; **a low one is a lively little cascade.**
- Both are quiet enough to talk and fight over.

**Why.** The user asks for "good normal sounds" and turned down anything like white noise, which is what most recordings of waterfalls are. Astra made these from drops and gurgles instead, with the hiss kept down.

**Trade-off.** A fall takes one of the ten sustained sounds while you are near it. In a big fight the nearer ones go first.

**How.** `game/packages/client/src/audio/water-falls.ts` (`FALLS`). The picture says where the lips are (`fallNear`, `world/kit-fall.ts`), so a fall added to any map is heard without more work.
