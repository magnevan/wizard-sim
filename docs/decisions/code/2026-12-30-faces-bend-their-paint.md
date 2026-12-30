---
status: accepted
date: 2026-12-30
topic: 3D view
---
# A face moves by bending its paint, with no bones or shapes

**Context.** The models come from Meshy with one bone for the head and the eyes and mouth painted on. The person who speaks should talk and blink ([design](../design/2026-12-30-speakers-faces-move.md)), 36 people of them, and more with each story.

**Decision.** `tools/faces/measures.json` says where each face's lids, lips and chin are, about 25 points a person. `tools/faces/make.py` draws the head flat from the front (`content/assets/faces/<look>.webp`, 512 px) and writes the points in that picture's measure (`faces.json`). In the game (`client/src/art/face-look.ts`, `face-glsl.ts`) the fragment shader looks up where in that picture each spot of the face takes its colour from, so the lid's skin slides down over the eye and the lips part; the vertex shader moves the lips' corners and the chin.

- Every picture has the eyes equally far apart, so one set of constants fits all.
- A face at rest returns at once and shows the model's own paint.
- Who speaks is found by place: the captions say where the words come from, and the nearest one posed within 1.3 u talks, one frame later. So bodies and people of the scenery both work with little to pass along, and nothing of it is in the sim. Where the words are a sim body's, no other body can take them; where they come from a mere place (a call from inside a house), a body without a face can't, or the skeleton at the door would nod along.
- The clock is `tickOf`, which runs on while a big moment holds the world still: `clock[0]` doesn't, and the mouth would stand still just when the camera is close.
- A face makes the body's material another shader program. The wardrobe ([warm-up](2026-12-22-fight-programs.md)) therefore has a third body, the goblin wearing the war-lord's face, which needs no picture. The picture of a face is fetched with its model and sent ahead with the newcomer's other pictures.
- `faces.json` keeps a hash of each model, and `face-look.test.ts` fails when a model has changed since it was measured.

**Why.** No credits, no new rig, and about ten minutes for a new person. Bones for a jaw and lids would need each head's mesh cut open at the lips, where the models have no edge.

**Rejected.**
- Swapped textures for open and shut: jumps between poses, and a texture for each.
- Morph shapes: the points round the painted mouth are too few to open it.

**Consequences.** A new model, or a changed one, has to be measured again. It holds up at three times the size of the closest camera, not closer. Where a head's mesh is coarse round the mouth, `drop` in the measures keeps the chin still, or the lips' line breaks. A mouth modelled open has to be closed first (`close.py`), which changes the shipped .glb.
