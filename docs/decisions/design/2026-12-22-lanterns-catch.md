---
status: accepted
date: 2026-12-22
topic: Sound
---
# Graduation's lanterns catch with a puff of flame, not a chime

**Decision.** Each lantern in the graduation court lights with the soft puff of an oil flame catching, a little lighter in pitch for each wizard after the first graduate. It has no note in it. The wind chimes it replaces are gone from the bank.

**Why.** Magne: "The initial chime sound that happens when you first load the game sounds awful" (issue #561). The first graduate's lantern, 3 s into the opening, is the first chime anyone hears.

**Rejected.** A slower take of the same flame, and one low toll of a distant tower bell. Magne on the three: "Out of these I guess A", then, offered Astra's version, chose it.

**Astra's version.** Astra heard that first pick as "a little brass mechanism rattling shut" and remade it from a new recording of a wick catching: a double flick, a small breath of flame and a few crackles. By its own ear it still sounds a little like a lighter.

**How.** `composeBench` in `game/packages/client/src/audio/recipes.ts`.
