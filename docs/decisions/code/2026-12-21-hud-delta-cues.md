---
status: accepted
date: 2026-12-21
topic: Client and UI
---
# HUD delta cues, Binding order and the HUD's rebind entry

**Area:** `game/packages/client/src/bar-delta.ts`, `painted-hud.ts`, `hud-style.ts`, `menu.ts` (`rebindRunes`); builds on [the painted HUD](2026-12-21-painted-hud-dom.md); from Magne's playtest notes.

## What

- **Bars:** `BarDelta` is a pure state machine over a 0..1 value and a time step. The fill eases to the value (time constants: 0.07 s falling, 0.28 s rising). A loss leaves a lighter chunk at the old value for 0.4 s, then drains it to the fill (0.22 s). A gain draws a bright lead at the new value while the fill catches up. A change of 12 % or more flashes for 0.35 s. Each bar has three clipped copies of its fill (fill, chunk, lead) and a flash overlay; the HUD writes `clip-path` only when a 1/200 step changed, and nothing while the bar rests.
- **Binding order** (gone since 2026-12-30: [only what is held has a ring](../design/2026-12-30-sigil-key-like-a-rune-key.md)): the sim lists cooling rings soonest-first, so a ring that finished jumped from the left of the cooling group to the free end. `orderSlots` (client only) lists held, then cooling slowest-first, then free: the ring closest to ready sits next to the free rings and becomes free where it stands. The sim's `bindingSlots` is unchanged.
- **Rebind entry:** a click or right-click on the HUD's rune keyboard opens the rebind screen (menu `rebindRunes`), with a hover hint and a one-time tip kept in localStorage.

## Why

- **Time constants, not per-frame fractions:** the same look at 30 and 144 fps, and a stalled frame (dt capped at 0.1 s) cannot skip the cue.
- **Client only:** the bars read the world's value each frame, so the cue costs the sim nothing and rollback or a seat change just snaps (the state forgets itself when the HUD hides).
- **Reorder in the client:** the sim's order is read only by the HUD, but `bindingSlots` is shared with tests and tools; a pure client function is the smaller change.
- **Click gate:** the HUD sits where aiming happens, so the click is taken only while the mode is idle (nothing cast, channelled or queued) and the pressed button is the only one down; the window's capture phase stops it before the game's input. The cost is that a click aimed at the world behind the keyboard, with an empty queue, opens the screen instead. Rejected: a Ctrl-click (not discoverable); a hit box that always takes the mouse (swallows casting clicks).
