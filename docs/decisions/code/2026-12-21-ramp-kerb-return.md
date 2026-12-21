---
status: accepted
date: 2026-12-21
topic: 3D view
---
# A ramp toe on the paving's edge gets a kerb return that follows its curve

**Context:** `toeKerb` only ran a kerb when the toe stopped short of paving. At walk B frame 05 (#286) the toe already stands on the paving's edge, but the edge curves away outward, leaving a lawn wedge by the toe.

**Decision:** in that case `kerbReturn` (kit-render.ts) traces the paving's first stone past the toe's end line for a few steps outward (`KERB_RETURN`, 2 u) and lays a kerb at the toe base course's height along it, as a polyline, so it follows any curve. It stays in the generator, so every ramp gets it; no scene was edited.

**Rejected:** a fixed quarter-round (wrong for paving edges that aren't circular); editing the one scene.
