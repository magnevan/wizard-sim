---
status: accepted
date: 2027-01-02
topic: Spell grammar and elements
supersedes: [design/2026-12-14-lens-cut]
---
# Sigil alone on Force conjures a floating light

**Decision.** Right-click with only Sigil queued throws a small magical light that floats to the cursor and hangs there. It may be temporary.

- **It holds no Binding.** You keep three at a time and a fourth puts out the oldest. Otherwise they hang there until the party makes camp.
- **It takes the color of any spell or elemental weapon blow that touches it,** anybody's (orbitals, auras and wards leave it alone): two elements swirl as two colors, Fire flickers and Lightning crackles. It keeps the color until the next spell.
- **Spells shove it** and it swings back to where you hung it. Lightning with nobody to strike leaps to it.
- **It lights the ground** round it in its color, most of all at night. It hurts nobody, heals nobody, stops nothing, and the shades don't mind it.

**Why.** Magne, 2027-01-02: "This might be temporary. But since we don't have a sigil right click spell. Could we make it just conjure a magical floating light? It shouldn't bind a sigil" ... "We could give it some cute interactions like taking on the color of spells its hit with" (project message `cmsg_015LhQh3tCiWgMi5drVsw856RPdP6FcqAtYKwDN8HZGydD`). The spell had been empty since the Lens was cut, and the Lens stays cut.

**Trade-off.** The Sigil key still asks for a Binding before it takes a queue slot (free, or on its way back), as it does for every Sigil spell. So somebody whose Bindings are all in use can't throw a light, unless they hold a weapon.

**Rejected.**

- A light that fades after a while. A light you hung should still be there when you come back; three at a time keeps the count down.
- A light that keeps shades away. That would make it a tool with a right place to stand, and their fights were to be solved with fire and the town's lamps.

**Record.** `LIGHTS` in `game/packages/sim/src/lights.ts` owns the numbers, `game/packages/client/src/view3d/fx/floating-light.ts` the look.
