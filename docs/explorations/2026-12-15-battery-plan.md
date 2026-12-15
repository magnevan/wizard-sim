# The battery in the one world: a short plan (2026-12-15)

**Status:** built at tier 2 (grey kit scene, the lesson running) on this date; nothing here is decided for the art. Step 4's battery piece of [building out the map](2026-12-14-building-out-the-map.md#step-4-the-slice-to-tier-2-up-to-four-sessions-at-once-once-steps-2-and-3-are-in). The slice ends on this fight.

## What a player gets

You come up the road from the shore (walk B), climb the south gate's flight onto the bluff, and you're in the battery's rear yard: the well in the middle, its feed lines running out to four glyph circles, each at the foot of a defence's tower against the wall. Through the gate, past its standing fire, goblins are already hacking at the stakes in the killing ground. As the first wizard comes within 24 u of the well, the lesson begins exactly as in the battery's own room: step into a circle and press X, then the ring, the flamethrower, Place, the brute, the free fights while the well fails, the dry well, the infusion, the goblins through the gate, and X at the well to repair it.

## The layout

The battery room's layout (`tools/segments/01-opening/battery-level.py`), unchanged in its distances, laid on the kit's 2 u lattice at the district's centre (297, −214), 84 × 72 u, at +6 m:

| Part | District position | In the kit scene |
|---|---|---|
| The treeline | north band −250 to −246, and down both sides | `woods` terrace, three dirt gaps where enemies come out (`gap-0..2`) |
| The killing ground | y −244 to −218 | sand, with 14 stakes (`stake-*` markers, drawn by the client) |
| The wall and its gate | outer face y −217; gate x 293 to 301 | a 3 m rampart with a parapet; the gate's fire between `gate-fire-w` and `-e` |
| Four defences | x 271, 284, 310, 323 at y −213 | gate towers as stand-ins (`tower-0..3`); circles 4 u behind (`circle-0..3`) |
| The well | (297, −197) | a brass block, `well`; feed lines as glyph paths `feed-*` |
| The rear yard | y −214 to −178 | paving, a storehouse block, lamps, crates, and the boiler stack (`setpiece.battery-stack`, 14 m and smoking) in its south-east corner as the tall cue for walk B (walker pin p7) |
| South gate (seam 10) | x 294 to 302, y −177 | a flight down to the road's pad, where the map thread's road B arrives |
| West gate (seam 11) | x 255, y −196 to −188 | a flight down to the gorge bridge (walk C, not in the slice) |

Ground outside the battery stays the grey walk's (`outside`), so it opens only at its two gates.

## What's stand-in

The towers (gate towers), the well (a brass block), the defences' heads (a grey box and barrel on each tower, turning to the driver's aim) and the stakes (posts) are placeholders for tier 3. A wizard driving a defence is drawn at their circle and the fire leaves the muzzle, past the wall; the sim keeps them at the muzzle as in the battery's room.

## Not done

- The other places' lessons don't run in the one world yet, and your pools there are free play's (full) rather than the campaign's (Life from the infirmary, Fire from the battery). The battery's lesson runs with them.
- Walk B's ambush (`ambush-b`) is still only a marker.
- The stack reads close up, but at play zoom the battery is off screen from the head of walk B's ramps (about 140 u off) and from half way up the lawn run (about 75 u): no object at the battery can pull you on from there. That wants a lookout pull-out at the ramp head, a plume tall enough to rise into the frame, or a cue on the run itself (shot `opening-battery-cue`).
- The battery's art: towers, heads, well, scorched ground, the treeline as trees.
