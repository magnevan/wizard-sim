---
status: proposed
date: 2026-12-24
topic: Menus, UI and onboarding
---
# The F1 panel has its own short text, and says what each rune adds

**Decision.** The help panel no longer cuts the Spell Atlas's text down to fit. It has a text of its own (`help-text.ts`):

- Each row is one whole sentence: what this cast does with these runes.
- The chosen row adds what else is worth knowing, and one line for each added element ("Sets them alight.").
- A spell's text says only what is particular to it. What a Binding is, how to block or charge, and what being wet does aren't explained on each spell. The row names a Binding or Concentration in one word.
- Casts that hurt the caster say so on their row.
- Rows that differ only in where you aim are neighbours: the ring stands between the burst (or weapon) and the placed spell, since it is one of those two aimed at yourself (the user, 2026-12-24).
- Numbers stay behind "Show numbers" (Shift+F1), as labelled lines in metres and seconds. What one more rune would change is a sentence.
- It is drawn in the painted style and readable type of the rest of the screen, in place of the pixel game's small capitals.

**Why.** The user asked for the panel to be reviewed and made clearer, descriptions included. A fresh agent read it cold. Rows ended in "...", often before the effect, and mixes repeated one description whatever was added. Tags such as "+WEIGHT" said nothing. The Atlas's text also runs ahead of the game, so the panel promised things that don't happen.

**What was wrong and is now right**, in the panel and in the Atlas where it said the same:

- Steam sprays and bursts were said to hide you. Only a placed cloud, the Steam veil and a Steam-coated shield do.
- An Arcane ward was said to resist Arcane. No ward stops Arcane damage; the rune only makes Arcane hits drain the ward less.
- Stone armour was said to stop only blows. It stops everything except Arcane.
- Shield with Ice was called a Rime kite. The game gives the Spike kite.
- Elements added to a Bulldoze were said to ride on each shove. They are their own auras, so Arcane in one opens you.
- A lightning turret was said to jump on to others. Its arc stops at its target.
- A Leaf aegis was said to heal for each hit blocked. It heals for as long as it is held up, and doesn't bite back.
- The numbers for what a blink leaves behind, the Fire, Steam and Lightning auras, orbs, and a weapon's Strike were off or missing. `help-numbers.test.ts` now casts them and compares.

**Rejected.**
- Explaining Bindings and Concentration under each spell that uses one: the first version did, and the user turned it down on 2026-12-24 ("That's context that would have to repeat too much").
- Shortening the Atlas's text instead: it is the design's own reference, read at a desk, and describes rules that aren't built yet.
- Showing everything for every row at once: five full descriptions are a wall of text in a fight.
- Leaving the numbers on: most of what a new player needs is the sentence.

**Trade-off.** A spell that changes now has two texts to keep up. The tests catch a wrong number and a broken line, not a stale sentence.

**Record.** The F1 panel thread, 2026-12-24. How to write it: [Writing game text](../../presentation/game-text.md).
