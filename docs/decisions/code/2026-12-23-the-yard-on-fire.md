---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The burning yard is a mode of its own, and its straw is bodies

**Context.** [The burning yard](../design/2026-12-23-the-yard-on-fire.md) needs straw that any Water cast puts out and any blow beats down, creatures that move fire on purpose, and an old soldier who already belongs to two other modes (the yard's lesson and the infirmary).

**Decision.** `withYardFire` in `sim/src/yard-fire.ts` wraps the opening's mode. Its state is `w.yardFire`.

- **A bale is a body** (archetype `bale`), so sprays, puddles, rain, blows and aiming reach it with no rule of their own. Its health is more than any blow takes. Soak past `YARD_FIRE.soaked` puts it out, and `beat` counts blows. Straw that isn't burning takes no blow. If a bale's body is taken away (the Tools panel clears enemies) it comes back, since the fight can't end without it.
- **`EnemyRules.draws`** lets a mode say which flames draw a given body. Without it, every cinder would run to the newest bale. Here a pack is drawn by its own bale, or by any newer flame that is no bale, so a wizard's Fire still pulls packs away.
- **The routes are written down** (`NEXT`): two fixed ways round the yard to Bram's bale. Nothing searches for the next one.
- **`callYardFire(w)` starts it.** The dry basin calls it as it begins to fill (`basin.ts`), and so does the yard's own checkpoint.
- **Bram is an ally body** once it is called, and the infirmary and the drum's lesson leave him alone from then on. The battery's rule for wizards who are down stands aside while the yard is fought.
- **Measured by a script** in `sim/test/yard-fire-play.ts` (blade, spray or splash, one to four wizards); the test holds the splash to about twice the blade's speed and the spray to nearly that.
- **`soaksThrough`** (`archetypes.ts`) lets a Water spray soak cinders and straw whole however many stand in front. Every other body behind the first still takes `COMBAT.sprayFalloff`. A cinder goes out at 0.8 of a full soak, everywhere it appears.

**Rejected.** Straw as burning floor cells: Water reaches them, but blows and aim don't, and cinders can't be told apart by which they came from. A distance search for the next dry bale: the fire would go round Bram as often as towards him.

**Consequences.** The place is tied to the `drum` marker, as the lesson is. A second burning place would need the bales' places and routes passed in.
