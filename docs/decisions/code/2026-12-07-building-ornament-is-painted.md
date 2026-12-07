---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Building ornament is a Codex painting on one flat face, never relief built in code

**Context.** The library's window plaques, keystones, arched doors, column capitals and gable emblem need carved, gilt detail. A first plaque was built in code as raised relief (a frame with a lozenge standing out of the wall); the user rejected it as looking ridiculous ([thread](../../threads/building-kit.md)).

**Decision.**
- Each piece of ornament is a Codex picture in `game/content/generated/textures/decor/` (`plaque-book`, `keystone`, `door-arched`, `capital-band`, `emblem-book`; prompts in `tools/concept-gen/prompts/2026-12-07-building-textures/`).
- A `Face` may carry its own texture coordinates (`uv`) and normals (`nor`) (`building/model.ts`); `geometry()` in `mesh.ts` uses them in place of the metre coordinates and the flat normal. A picture fills one face fitted to the thing it dresses: the plaque's panel, the keystone's front, a round-headed door's leaf, the capital's bell, the emblem's panel.
- `picture()` and `plaque()` in `surface.ts` make the materials: gilt, softly lit, with a little glow of their own colour so the painting reads in shade.
- A plaque is a painted panel sunk behind a splayed reveal into an apron of dressed stone that hangs from the sill (`openings.ts`); only that stone is built.

**Why.** Carved detail built in code does not match the painted look of the kit (and ornament built that way is against the project's no-code-drawn-ornament rule). A painting carries the carving, the gold and the shading at once, so the geometry stays plain and the look can be redone by repainting.

**Rejected.**
- Plaque built as relief geometry in code (a framed panel with a lozenge): rejected by the user as looking ridiculous.

**Consequences.** Ornament has no real depth; the picture's proportions are fixed (the plaque's is `PLAQUE` in `openings.ts`), so a field of another shape shows more of the picture's plain margin. The pictures are editor-only like the other building textures. Made models for these pieces are still possible later.

**Record.** [The thread](../../threads/building-kit.md); [surfaces](2026-12-07-building-surfaces.md).
