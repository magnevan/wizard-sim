---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Walls and boxes stand on a plinth by rule

**Context.** Magne, 2026-12-16, on how floors meet structures: "Otherwise having some base plinth also just helps generally". The opening's buildings all carry a plinth course in their files, but nothing made a new building file have one. Standing boxes (planters, troughs, a topiary's tub, a plain pier) met the paving with a bare edge. The contact film (code/2026-12-16-contact-at-the-foot) darkens that line; a plinth gives it a shape too.

**Decision (solved by rule; a file may opt out, none needs to opt in).**
- *Buildings.* `building/trim.ts coursesOf` gives every volume that stands on the ground (base at most 0.05 m) and has no plinth of its own a default plinth: the `plinth` profile at scale 0.5, so 0.42 m high and 0.08 m out. It is broken at doors, passages and arcade openings, as every course is. A file opts out with `plinth: false` (model.ts `Building.plinth`). A volume's own plinth course (any course from the base at its foot, `isPlinth`) replaces the default, so the opening's buildings, which all have one (0.84 m on the gate lodges and kiosk, about 1 m on the academy buildings), keep theirs unchanged.
- *Stone.* Every plinth, default or authored, is drawn in `surface.ts plinthStone`: a shade darker and rougher than the wall stone, larger blocks, more moss at the foot. Masonry retaining walls and parapets (`kit-masonry.ts`) draw their plinth in the same stone, so a wall and a building beside it stand on the same course. Their plinth starts at the lower floor (0.84 m high, 1.05 m on walls over 3 m): the same height as the gate lodges' and kiosk's. Masonry runs opt out of the default, which would only lie buried in their footing.
- *Boxes.* `kit-contact.ts` finds which standing pieces are boxes: one foot, between 0.03 and 6 m², and the section through the piece between 0.2 and 0.32 m over its foot covering 0.85 to 1.15 times the foot's area. So legs, a moulded base of the piece's own (a section smaller than the foot), and building-sized pieces are left alone. Each box gets a base course (`baseCourses`) swept round its foot outline in the plinth stone: 8 to 12 cm high by the foot's size, 3.5 cm out, chamfered. 47 on the opening.
- *Outer line.* The default plinth's face is 0.08 m out from the wall; the authored ones at scale 1 to 1.2 are 0.16 to 0.19 m out. A road border row is laid to that line.

**Cost.** Laid once at build. The foot search does the box test on the way through the triangles it reads (where they cross the band's two heights), and only pieces under 3 m across follow their own corners rather than the 0.1 m grid. On the opening (headless Chrome, software GL): the contact film and base courses about 350 ms for 769 feet, against about 215 ms without (main 8e35b0f). The plinth course adds no build step: it is one more swept course.

**Tests.** building-trim.test ("a plinth by rule": present with nothing in the file, 0.3 to 0.45 m high, 0.08 m out; `plinth: false`, an authored plinth and an upper volume get none). kit-contact.test ("base courses": a planter box gets one 8 to 12 cm high and a few cm out; a legged stool, a flared urn and a hut-sized box get none). kit-masonry.test ("masonry plinth": its plinth faces from the lower floor; no default plinth under it).

**Rejected.**
- *An editor warning for a building without a plinth.* Every ground wall wants one; a rule needs no one to act.
- *Raising the opening's authored plinths to the default.* They were judged in review at their height; only files with none get the default.
- *Base courses for every standing piece.* A base under legs or under a moulded foot doubles a base the model already has.
