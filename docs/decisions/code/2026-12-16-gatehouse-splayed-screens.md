---
status: accepted
date: 2026-12-16
topic: Content pipeline
---
# A gatehouse on a road under the camera is a tower and lodge, a low pier, and two arched screens splayed between them

**Context.** The opening's roads run east to west, and the game camera looks north and down at 46°. It sees about 12 u south to 20 u north of the player. A gate across such a road has its arch in faces turned east and west, so the camera sees them almost edge on. The first gatehouse family (one block with the arch, between towers) showed a blank wall and a flat roof from the road, and the whole block faded once a wizard stood in the passage, so no arch was ever seen. The map lead asked for a different gate: a tower north of the road and a low pier south of it that never fade, joined by an arched span that alone fades, turned or splayed so its arch face is seen on approach. Tower about 9 m, span about 5 m, richness in the bottom 5 m, and slate roofs rather than flat terraces.

**Decision.** `gate-standard` and `gate-main` are placed facing south:
- North of the road: a 9 m tower, with a wing of a low lodge either side of it.
- South of the road: a pier 1.2 m tall.
- Between them: two thin (0.8 m) screens, each pierced by an arch. They run from the pier out to the lodge's ends, turned 31.5° off north to south, so their outer faces turn south-west and south-east. Approaching from either side, the camera looks at an arch face.

The screens' ends are cut flush with the lodge's and pier's faces instead of being square. That way no volume overlaps another, and `rangeLinks` doesn't make the lodge or pier fade with a screen. The lodge is two wings touching the tower, not one block through it: a wall laid flat over the tower's face hid its door.

Each arch is 6.4 m along its screen, so it keeps 5 m clear across the road through the screen's thickness. An arch that runs close to a skewed end loses its way: the passage leaves by the end instead of the inner face (`passageCuts`). That is why the screens are about 8.3 m long.

The pier stays low: a ray from the camera to a wizard at the passage's south edge passes over it, so it doesn't fade. The lamps and banners stand in the scene beside the gate (`yard_buildings.py GATE_DRESS`; the court's main gate carries the same set). Planters by the pier sat off the flat ground on both roads, so the planting at its foot is left to the planting pass.

**Why.** Both arch faces can be seen by a camera looking north only if they face partly south. A single turned span would show its arch from one approach only. Two screens splayed from a pier show it from both, and the pier and tower keep the gate standing while the screens fade around a wizard.

**Rejected.**
- A single turned span: from the other approach it is edge on.
- Screens meeting at the tower (a V opening south): their outer faces turn north, away from the camera.
- Square screen ends: they overlap the lodge and pier, which then fade with the screen.
- A fade flag per volume: a code change that the geometry makes unnecessary.

**Consequences.**
- A gate takes about 11 m east to west and 14 m north to south.
- Gates on roads running north to south still need their own form.
- `gate-postern` is the old form, kept for a way between two walls.

**Record.** [building volume fade](2026-12-15-building-volume-fade.md) · [building kit](../../threads/building-kit.md)
