---
status: accepted
date: 2026-12-16
topic: 3D view
---
# A building object may face any bearing; the yard's ranges stand round its arc

**Context.** The drill yard's ranges and armoury were white boxes of roof terrace (`t-ranges`, `t-armoury`) traced from plan D, whose ranges follow an arc round the pit. Building objects faced only N/E/S/W, so a range piece couldn't follow the arc.

**Decision.** A scene building object may carry `turn`: the compass bearing of its front in degrees (0 north, 90 east, 180 south). It wins over `front`. `compile.py front_of` turns it into the instance's `rot`, and the outlines room.py walls in are turned the same way. The game and the map editor already turn a building by `rot` (kit-render). The editor's own building draw reads `turn` the same way, Q/E add 90° to it, and a Facing button puts the building back on N/E/S/W. The see-through fade and the range links work in world space and the building's own plan, so they need nothing more for the turn. The yard's buildings did need two more links: a volume starting above another's foot (a turret out of a pavilion's wall) fades with it, and so does one grown from it (`of`).

`tools/kit/yard_buildings.py` makes the yard's buildings:
- three range pieces along chords of the arc (`range-yard`; the middle one `range-yard-gate`, with its gate on the pit's axis), each with an arcaded ground storey toward the pit and three calm storeys over it;
- round towers (`yard-tower`) at the two kinks and at the free east end;
- the armoury (`yard-armoury`, two storeys), turned 30° past the pit's centre toward the south so its door faces south-east: facing the pit straight on, the door stood edge-on to the game camera.

Under and just behind the buildings is a non-walk floor at the pit's height (`t-ranges-foot`). In front of them the pit's path runs on, and behind them is meadow at the rim's height (`t-behind`). The east range ends at 322° instead of the plan's 335°, so its end tower stays off the rim's north-east tip. That tower (`yard-tower-end`) stands on a 3 m drum level with the north-east flight's paving, the flight's corner is squared up to it, and the pit's curved front (`r3`) stops at 322°: swept on past the tower, it left a sloped wedge of bare ground between the tower and the flight. In the battery, the storehouse block (`t-store`) becomes `battery-store` on the rear yard's paving.

**Rejected.**
- *Pavilions at the range pieces' ends:* round the arc they left 3 m of a 14 m range between two pavilions. The towers are the ends instead.
- *A frontispiece volume over the gate bay:* it stood apart from the range in the fade, so it was left floating when the range faded. The gate's frontispiece is a cross gable grown from the upper range (from its base, above the gate's door), and the fade links a grown volume with the one it grew from (`place.ts rangeLinks`).
- *Re-tracing the yard from plan D:* that would lose the scene's later edits. yard-d.py keeps the blocks as the plan's record, with a note.

**Consequences.**
- Two placed buildings may meet at an angle, as the west range does with the armoury. They aren't joined; each draws whole.
- The arcade's inside isn't walked: the foot terrace under the ranges is non-walk.
- `building-in-game.test.ts` checks the buildings yard's turned range against its file, and `test_building_terraces.py` checks `front_of` and a turned outline.
