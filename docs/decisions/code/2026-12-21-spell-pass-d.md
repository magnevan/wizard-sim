---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# The spell pass in the game: swapped Shift casts, friendly auras, the plain blade, spell shaping as a technique

**Area:** `game/packages/client/src/input.ts` (and the key labels in `help-model.ts`, `menu.ts`, `yard-text.ts`, `battery-text.ts`, `inspect.ts`); `sim/src/structures.ts` (auras, the weapon cast), `compile.ts`, `world.ts` (`shapes`), `mode.ts` / `modes.ts` (`Mode.shaping`), `elements.ts` (`weaponKey`), `config.ts` (`STRUCT.auraFriendShare`); `tools/spell-atlas/rules-d.js`; step 6 of rule set D ([thread](../../threads/spell-rules-d.md), #148, [the spell pass](../../explorations/2026-11-27-spell-pass.md))

## What

- **The Shift casts swap, at the mouse and nowhere else.** The sim's buttons keep their meaning (`BTN.area` Place, `BTN.weapon` the burst, conjure and ring); `KeyboardMouse.sync` now sends Shift+LMB as `BTN.area` and Shift+RMB as `BTN.weapon`. The ring rules (`onYou`) are on the sim buttons, so they came across unchanged: the elemental ring is Shift+RMB released on you, Shield's and Sigil's ring Shift+LMB on you. A Place drag stays a Place until its mouse button is released, whatever Shift does, because the held bit is set on the press and cleared only on the button's release. The gamepad is untouched (it has its own buttons). Rune rebinding is untouched: it moves letters, not mouse buttons, and the help panel reads both maps.
- **The hands swap with them.** With nothing queued the same two buttons are your hands' Special (Sweep, javelin, Hail, Siphon, Mend) and Retreat. They ride the same sim buttons, so Special is now Shift+LMB and Retreat Shift+RMB.
- **Damaging auras hit friends, closer in.** The Fire aura burns, the Spike aura stabs and the Lightning aura arcs to a friend within `STRUCT.auraFriendShare` (0.5) of `auraRadius` (1.25 u against 2.5 u). Lightning arcs twice: to the best enemy in the full radius and to the best friend in the short one. Frost (a chill), Mist (a soak), Bulldoze (a shove) and Regeneration stay as they were: they are not damage.
- **The plain blade.** Sigil alone, conjured, is `weapon = EL.sigil` with no payload: physical hits only, 30 uses, one Binding. `weaponKey` maps it to the sword's rows in `ARMS`, so it swings, recovers and sweeps like the sword with none of its flame; its Heavy is a plain harder blow (no wave). The plain Mirror buckler (Shield alone) already was this: a block that glances shots, a parry that turns one back, a Backstep and full-speed blocking. A test now pins both.
- **Spell shaping is a technique.** `Mode.shaping` (default off) says whether it is unlocked. The sandbox rooms (the practice ground and its dev stages) and Survive have it; the campaign modes do not. Where it is unlocked, the plain blade is conjured with `seats.wand = 1` and while it is held (`shapes`) your harm spares allies and your heals spare enemies, as the sculpting wand did. Where it is locked the blade is only a blade. The old wand state (a weapon of no element) is gone: `devConjure('wand')` now means the shaping blade.

## Why

- **Where the swap lives:** the sim's buttons are named for what they do (Place, burst), and the replays, the bots and the gamepad all speak them. Swapping at the mouse changes the hands of the player and nothing the sim can disagree about, so no golden or mode hash moved.
- **Hands swap too:** the mouse has two Shift buttons and the spell pass swaps them as a pair. Keeping the hands on the old buttons would need the input layer to know whether runes are queued, which it must not. The cost is that Special and Retreat move for muscle memory; Retreat on the right ("fast, out of my hands") fits the pass's own rule.
- **A friendly radius of half:** a partner at your shoulder (centres about 1 u apart) is caught and one two steps away is clear, so you can keep a partner out of it by standing apart, which is the pass's point. First pass; one number, `auraFriendShare`.
- **The blade is a weapon id, not a flag:** every per-weapon table (`ARMS`, reach, the client's props and trails) is already read by the weapon's element, so a weapon of `EL.sigil` plus one key function (`weaponKey`) reused all of it. The alternatives were a fire-weapon with no payload (it would have thrown the fire wave on its Heavy and drawn flame trails) and a new table row in a dozen places.
- **Shaping rides the blade rather than a new key:** the pass says shaping is outside the spell grid, and a toggle needs an input the game does not have. Tying it to the one thing that already carried it keeps this minimal; a campaign grant is `shaping: true` on a mode, or later a field on the party.

## Trade-offs

- With shaping unlocked (the practice ground, Survive) the plain blade's own blows also spare allies. A Survive player who wants to hit a friend with the blade cannot; nothing else is lost.
- The plain blade's trails and burst draw in Sigil's colour, and its prop is the sword's. A look of its own is the visual pass's job ([spell-effects-3d](../../threads/spell-effects-3d.md)).
- `Mode.shaping` is a code-side flag, not saved state: a campaign that grants shaping mid-run needs the party to carry it (not built).
