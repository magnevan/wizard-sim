---
cssclasses:
  - ws-polished
---

# Vision (draft)

Distilled from the first conversation (2026-11-02) and revised since. Record pillar revisions as [decision records](decisions/README.md). See [Current state](current-state.md) for the playable build.

## Pillars

1. **Mastery lives mostly in the player's hands; character growth widens what your hands can do.**
   Most power comes from what *you* know and can execute. A returning player should be strong from minute one because they remember how to cast. Campaign growth raises the ceiling of what skilled hands can express through more runes, faster regen, and new elements and casts. Progression can help a player lean into a playstyle, keep more things active at once, or speed up as they warm up. Keep baseline spell damage tied to the cast itself. *(2026-11-03; reworded 2026-11-07 for the RPG-paced campaign.)*

2. **Spells are a language, not a menu.**
   Players compose spells from parts and discover combinations nobody told them about. The space should feel wider than Magicka's fixed set of shapes, without becoming unreadable to the caster, to teammates, or in the heat of play.

3. **Co-op is fighting side by side.**
   Your spells and blows don't hurt, shove or hold a friend, so the best place to stand can be right beside them. Spells should add up when friends fight close together, and never be a reason to keep apart. Empowering an ally is still something you set up on purpose, not a side effect of hitting them. A skilled player should be able to commit fully to a *support* role that is as expressive and skill-based as dealing damage, and that lets them carry less experienced friends. *(Replaces "a dance, with friendly fire included" on 2027-01-01, [record](decisions/design/2027-01-01-no-friendly-fire.md). Some friendly fire may still be tried at the margins: part of it, or only its effects.)*

4. **Room to think and to play.**
   The pace is slightly slower and more deliberate than Magicka's: choosing the right spell beats twitch reflexes. Casting rhythm is explicit and consistent, not hidden input cooldowns, and a spell isn't strong just because its keys are easy to type. A resource may encourage mindful casting. The campaign has dedicated, low-pressure spaces for experimenting with magic.

5. **Classic fantasy, told through places; an RPG-paced campaign.**
   A grounded fantasy world with a light touch (warmth, the odd dry joke), not Magicka's slapstick. Magic runs through the world as fields and veins that shaped where people live (`world/elements.md`). The campaign is long and the character grows across it. The world carries the story more than deep companions do: many characters, met in simple ways. *(Replaces "Cartoony and arcadey" on 2026-11-07.)*

6. **A reproducible playstyle.**
   Players should be able to build a personal style that works across the game. Elemental interactions with the battlefield are a given, but levels don't each lean on an environmental gimmick. Occasional gimmicks that force adaptation are fine. Level twists that boost or suppress your existing magic (a place where fire runs hot, a dampening zone) are welcome, and so are devices in the world whose input is your spells (a forge you feed Fire, a coil you charge with Lightning, a sluice you freeze shut). What to avoid is a minigame: a device or level mechanic with its own controls, outside the spell language. *(Clarified 2026-11-03; devices allowed 2026-11-07.)*

7. **Downtime is for preparing, and preparing well pays off.**
   Traps, primed spells, stored spells, and structures for allies reward using lulls wisely. Encounters need breaks and visible approaches for this to matter, but preparation is rewarded, not mandatory. Every spell shape must have a situation where it's clearly the best answer.

## Platform

Top-down. Mouse and keyboard first; gamepads already work for local co-op (seats 1–3), so don't design them out. Mouse is for moving and aiming, so spell input shouldn't depend on drawing shapes with it. Online co-op for two to four players runs in the browser.

## Open questions

- What makes [support play](ideas/support-verbs.md) skillful moment to moment?
- What do playstyle choices and warm-up progression look like in a campaign? [Progression ideas](ideas/progression.md)
- How does the [meditation dream](ideas/sanctum.md) fit into the campaign's rhythm?
- Do enemy attacks and casting time leave enough room to read a fight and choose a spell? [Spell balance](systems/spell-balance.md)
- How should Survive's power growth relate to pillar 1? [Survive design notes](explorations/2026-11-05-survive-mode.md)
