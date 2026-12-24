---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Chill slows by half from one rune and by 80 % at most

**Decision.** Chill slows by 0.8 × chill^(3/8) (`STATUS.chillSlow`, `chillSlowOf` in hit.ts), walking and attacking. One Cold rune slows a body of 100 health by about half, a goblin by two thirds and a brute by 40 %. It was in step with chill and at most 60 %, so one rune gave 19 %. How chill fills and fades is unchanged. Three rules go with it:

- Wizards are slowed as much as enemies.
- Fire thaws rune by rune: a Fire rune takes off what a Cold rune put on, and only the flame left over burns. Before, any Fire hit wiped all the chill. Fire in a healing spell, and the sword's warmth, still take all of it off a friend.
- A body that thaws keeps half the chill it froze with (`STATUS.freezeKeeps`), and the chill doesn't fade in the ice. Before, freezing used it all up.

**Why.** The user: "chill needs to be way stronger. We're giving up a lot of damage for it", then "basically push chill to be OP and then back off a little from there. I want defensive options to be strong in the game", since "chilling does not reduce the amount total HP we have to get rid of in an encounter". They picked 80 % over 90 % (the overpowered one) and 75 %. On wizards: "Wizards have tools, so i don't think they need special treatment. They can teleport, use a ward etc. We can tune it if we find it's needed from play." Thawing by amount follows their rule that effects are amounts, not switches. Keeping half the chill is Claude's addition, told to the user and not objected to: without it, freezing somebody would waste a strong slow.

**Trade-offs.**
- A one-rune Frost ring slows the friend beside you by about 67 %.
- You walk through your own freezing fog. In the grey ice room, crossing the gap by placing fog takes about 12 s, against 8 s before; the Frost ring and spray cross as fast as they did. The wind there now chills as one Cold rune, not two (`ICE.gustChill`), which slows a wizard about as much between gusts as before.
- Water that keeps falling can freeze the same body again. In Rain a fully chilled body freezes for 4 s, then once more for about 2 s, and is then too warm. ([Twice as long each](2026-12-24-freezes-last-twice-as-long.md) since 2026-12-24.)
- A Fire spell on a chilled body burns less until the chill is gone.

**Rejected.** Never slowing a wizard below half pace. Chill that fades more slowly: one ring would slow a crowd for over 10 s.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23. The curve uses square roots because an engine's `pow` may round differently.
